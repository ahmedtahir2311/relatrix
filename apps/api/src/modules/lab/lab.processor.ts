import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { and, eq, inArray } from 'drizzle-orm';
import type { LabConfig, LabKind, LabReport } from '@relatrix/contracts';
import { ExpectedError, reportError, reportToUser } from '../../common/error-tracking';
import { DrizzleService } from '../../database/drizzle.service';
import { labRuns, type LabRun } from '../../database/schema';
import { SandboxService } from '../../integrations/sandbox/sandbox.service';
import { ConnectionsService } from '../connections';
import { IntegrationsService } from '../integrations';
import { SchemaVersionsService, SchemasService } from '../schemas';
import { LAB_QUEUE, LIVE_QUEUE, type LabJobData } from './lab.queue';
import { RunCancelled, type RunContext } from './runs/context';
import { eventsOf, play, writeScript } from './runs/live';
import { testQueries } from './runs/queries';
import { rehearse } from './runs/rehearsal';
import { checkTenants } from './runs/tenants';

const LIMIT_MS = 10 * 60_000;
const SERVER_STOPPED = 'The server stopped while this was running. Start it again.';
/** How long a server that is stopping waits for a run to notice. */
const GOODBYE_MS = 5_000;

/** What every kind of run has in common: its status, its progress and how it ends. */
@Injectable() // so that Nest sees its constructor
abstract class RunProcessor extends WorkerHost implements OnModuleDestroy {
  private isStopping = false;
  protected abstract readonly logger: Logger;

  constructor(
    protected readonly db: DrizzleService,
    protected readonly schemas: SchemasService,
    protected readonly versions: SchemaVersionsService,
    protected readonly connections: ConnectionsService,
    protected readonly sandbox: SandboxService,
    protected readonly integrations: IntegrationsService,
  ) {
    super();
  }

  protected abstract work(context: RunContext<unknown>): Promise<LabReport>;

  async process(job: Job<LabJobData>): Promise<void> {
    const { runId } = job.data;
    const run = await this.patch(runId, { status: 'running' });
    if (!run) return; // stopped while it waited
    try {
      if (!run.schemaId) throw new ExpectedError('The schema was deleted.');
      const report = await this.work({
        run,
        config: run.config,
        schema: await this.schemas.getFullSchema(run.schemaId, run.userId),
        progress: async (percent, message) => {
          if (this.isStopping) throw new ExpectedError(SERVER_STOPPED);
          if (!(await this.patch(runId, { progress: { percent, message } }))) throw new RunCancelled();
        },
      });
      await this.patch(runId, { status: 'completed', report, progress: { percent: 100, message: 'Done' }, finishedAt: new Date() });
    } catch (err) {
      if (err instanceof RunCancelled) return;
      this.logger.warn(`Run ${runId} failed: ${(err as Error).message}`);
      // What a database says about users' SQL is theirs, not ours to collect
      const isOurs = !(err instanceof ExpectedError) && !('code' in (err as object)) && !('getStatus' in (err as object));
      if (isOurs) reportError(err);
      reportToUser(run.userId, { type: 'Lab run failed', message: (err as Error).message, where: `lab ${run.kind}` });
      await this.patch(runId, { status: 'failed', error: (err as Error).message, finishedAt: new Date() });
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.isStopping = true;
    await Promise.race([this.worker.close(), new Promise((resolve) => setTimeout(resolve, GOODBYE_MS).unref())]);
  }

  /** After a crash or a restart, BullMQ gives up on a run that was going. */
  @OnWorkerEvent('failed')
  async onFailed(job: Job<LabJobData> | undefined): Promise<void> {
    if (job) await this.patch(job.data.runId, { status: 'failed', error: SERVER_STOPPED, finishedAt: new Date() }).catch(() => undefined);
  }

  /** Changes a run that is still going. Undefined when it was stopped, or is gone. */
  protected async patch(id: string, values: Partial<typeof labRuns.$inferInsert>): Promise<LabRun | undefined> {
    const [run] = await this.db.db.update(labRuns).set(values).where(and(eq(labRuns.id, id), inArray(labRuns.status, ['pending', 'running']))).returning();
    return run;
  }
}

@Processor(LAB_QUEUE, { concurrency: 1, maxStalledCount: 0 })
export class LabProcessor extends RunProcessor {
  protected readonly logger = new Logger(LabProcessor.name);

  protected async work(context: RunContext<unknown>): Promise<LabReport> {
    // Their own server first: they connected it to be used
    const server = await this.integrations.sandboxServer(context.run.userId);
    const as = <K extends LabKind>() => context as RunContext<LabConfig<K>>;
    return this.sandbox.use(LIMIT_MS, async (sandbox): Promise<LabReport> => {
      switch (context.run.kind) {
        case 'rehearsal':
          return rehearse(as<'rehearsal'>(), sandbox, { connections: this.connections, versions: this.versions });
        case 'queries':
          return testQueries(as<'queries'>(), sandbox);
        case 'tenants':
          return checkTenants(as<'tenants'>(), sandbox, this.connections);
        default:
          throw new Error(`Run ${context.run.id} is in the wrong queue`);
      }
    }, server);
  }
}

@Processor(LIVE_QUEUE, { concurrency: 20, maxStalledCount: 0 })
export class LiveProcessor extends RunProcessor {
  protected readonly logger = new Logger(LiveProcessor.name);

  protected async work(context: RunContext<unknown>): Promise<LabReport> {
    const live = context as RunContext<LabConfig<'live'>>;
    const { id, userId } = live.run;
    const connection = await this.connections.find(live.config.connectionId, userId);
    await live.progress(0, 'Writing the story');
    const script = await writeScript(live, connection, this.connections);
    await this.db.db.update(labRuns).set({ script }).where(eq(labRuns.id, id));
    const events = eventsOf(script, live.config, connection.row.dialect);
    return this.connections.use(connection, (driver) =>
      play(live, script, events, driver, {
        // Also once it was stopped: taking it back goes by this
        report: async (report, done) => void (await this.db.db.update(labRuns).set({ report, script: { ...script, done } }).where(eq(labRuns.id, id))),
      }),
    );
  }
}
