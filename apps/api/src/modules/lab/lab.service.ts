import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { LabConfig, LabInfo, LabStatus, ListLabRunsDto, StartLabRunDto } from '@relatrix/contracts';
import { Paginated } from '../../common/paginated';
import { DrizzleService } from '../../database/drizzle.service';
import { labRuns, type LabRun } from '../../database/schema';
import { SandboxService } from '../../integrations/sandbox/sandbox.service';
import { ConnectionsService } from '../connections';
import { IntegrationsService } from '../integrations';
import { SchemaVersionsService, SchemasService } from '../schemas';
import { LAB_QUEUE, LIVE_QUEUE, type LabJobData } from './lab.queue';
import { eventsOf, rewind } from './runs/live';

const ACTIVE: LabStatus[] = ['pending', 'running'];

@Injectable()
export class LabService {
  constructor(
    private readonly db: DrizzleService,
    private readonly schemas: SchemasService,
    private readonly versions: SchemaVersionsService,
    private readonly connections: ConnectionsService,
    private readonly sandbox: SandboxService,
    private readonly integrations: IntegrationsService,
    @InjectQueue(LAB_QUEUE) private readonly lab: Queue<LabJobData>,
    @InjectQueue(LIVE_QUEUE) private readonly live: Queue<LabJobData>,
  ) {}

  async info(userId: string): Promise<LabInfo> {
    return { sandbox: this.sandbox.isAvailable || (await this.integrations.hasSandbox(userId)) };
  }

  async start(userId: string, dto: StartLabRunDto): Promise<LabRun> {
    const schema = await this.schemas.getFullSchema(dto.schemaId, userId);
    if (schema.tables.length === 0) throw new BadRequestException('This schema has no tables yet.');
    if ('connectionId' in dto && dto.connectionId) await this.connections.find(dto.connectionId, userId);
    if (dto.kind === 'rehearsal' && dto.versionId) await this.versions.getDesign(schema.id, dto.versionId, userId);
    if (dto.kind === 'tenants' && !schema.tables.some((t) => t.id === dto.tenantTableId)) throw new BadRequestException('Choose a table of this schema.');
    if (dto.kind !== 'live' && !(await this.info(userId)).sandbox) {
      throw new ServiceUnavailableException('This needs a test database. Connect one under Integrations.');
    }

    // Each takes a database, or writes to one, so a user gets one of a kind at a time
    const [active] = await this.db.db
      .select({ id: labRuns.id })
      .from(labRuns)
      .where(and(eq(labRuns.userId, userId), eq(labRuns.kind, dto.kind), inArray(labRuns.status, ACTIVE)))
      .limit(1);
    if (active) throw new ConflictException('One of these is still going. Stop it, or wait for it to end.');

    const [run] = await this.db.db.insert(labRuns).values({ userId, schemaId: schema.id, schemaName: schema.name, kind: dto.kind, config: dto }).returning();
    await (dto.kind === 'live' ? this.live : this.lab).add('run', { runId: run.id }, { jobId: run.id, attempts: 1, removeOnComplete: 50, removeOnFail: 50 });
    return run;
  }

  async list(userId: string, { offset, limit, schemaId, kind }: ListLabRunsDto): Promise<Paginated<LabRun>> {
    const where = and(eq(labRuns.userId, userId), schemaId ? eq(labRuns.schemaId, schemaId) : undefined, kind ? eq(labRuns.kind, kind) : undefined);
    const [rows, [{ total }]] = await Promise.all([
      this.db.db.select().from(labRuns).where(where).orderBy(desc(labRuns.createdAt)).limit(limit).offset(offset),
      this.db.db.select({ total: sql<number>`COUNT(*)::int` }).from(labRuns).where(where),
    ]);
    return new Paginated(rows, { total, offset, limit });
  }

  async getOne(id: string, userId: string): Promise<LabRun> {
    const [run] = await this.db.db.select().from(labRuns).where(and(eq(labRuns.id, id), eq(labRuns.userId, userId))).limit(1);
    if (!run) throw new NotFoundException('Run not found');
    return run;
  }

  /** The worker notices within a second or so. */
  async stop(id: string, userId: string): Promise<LabRun> {
    const run = await this.getOne(id, userId);
    const [stopped] = await this.db.db
      .update(labRuns)
      .set({ status: 'cancelled', finishedAt: new Date() })
      .where(and(eq(labRuns.id, id), inArray(labRuns.status, ACTIVE)))
      .returning();
    // It only waits in line if no worker has it
    await (run.kind === 'live' ? this.live : this.lab).remove(id).catch(() => undefined);
    return stopped ?? this.getOne(id, userId);
  }

  /** Takes every row of a live run out of the database again. */
  async rewind(id: string, userId: string): Promise<LabRun> {
    const run = await this.getOne(id, userId);
    if (run.kind !== 'live' || !run.script || run.report?.kind !== 'live') throw new BadRequestException('Only a live run that wrote something can be taken back.');
    // A worker that was told to stop may still be finishing its last change
    const isBusy = ACTIVE.includes(run.status) || (await (await this.live.getJob(id))?.isActive());
    if (isBusy) throw new ConflictException('It is still running. Stop it first, and try again in a moment.');
    if (run.report.rewound) return run;

    const config = run.config as LabConfig<'live'>;
    const connection = await this.connections.find(config.connectionId, userId);
    const made = eventsOf(run.script, config, connection.row.dialect).slice(0, run.script.done);
    try {
      await this.connections.use(connection, (driver) => rewind(made, driver));
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
      throw new BadRequestException(`Not everything could be taken back: ${(err as Error).message}`);
    }
    const [updated] = await this.db.db.update(labRuns).set({ report: { ...run.report, rewound: true } }).where(eq(labRuns.id, id)).returning();
    return updated;
  }
}
