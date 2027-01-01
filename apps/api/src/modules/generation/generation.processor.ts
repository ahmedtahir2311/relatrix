import { rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { and, eq, ne } from 'drizzle-orm';
import { ExpectedError, reportError, reportToUser } from '../../common/error-tracking';
import { DrizzleService } from '../../database/drizzle.service';
import { generationJobs } from '../../database/schema';
import type { GenerationExportInfo, GenerationReport, RefusalCheck } from '@relatrix/contracts';
import type { IDbDriver } from '../../integrations/target-db/db-driver.interface';
import { FileStore } from '../../integrations/files/file-store';
import { ConnectionsService, type SavedConnection } from '../connections';
import { findExistingRows } from './existing-rows';
import { GenerationGateway, generatingPercent } from './generation.gateway';
import { GENERATION_QUEUE, exportKey, type GenerationJobData } from './generation.queue';
import { GenerationRunner } from './generation.runner';
import type { WorkResult, WorkStep } from './generation.work';
import { FactError, topologicalSort } from '@relatrix/engine';

@Processor(GENERATION_QUEUE)
export class GenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(GenerationProcessor.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly gateway: GenerationGateway,
    private readonly connections: ConnectionsService,
    private readonly runner: GenerationRunner,
    private readonly files: FileStore,
  ) {
    super();
  }

  async process(job: Job<GenerationJobData>): Promise<void> {
    const { jobId, userId, config, schemaName } = job.data;

    // Each write to the job is refused once it is cancelled, so the work
    // stops at the next one
    if (!(await this.patchJob(jobId, { status: 'running', startedAt: new Date() }))) return;

    const path = join(tmpdir(), `relatrix-${jobId}`);
    let steps: AsyncGenerator<WorkStep, WorkResult> | undefined;
    let isStray = false;
    try {
      // Load schema with tables + columns + relationships
      const schema = await this.db.db.query.schemas.findFirst({
        where: (s, { eq: e }) => e(s.id, config.schemaId),
        with: {
          tables: { with: { columns: { orderBy: (c, { asc }) => [asc(c.position)] } } },
          relationships: true,
        },
      });

      if (!schema) throw new Error(`Schema ${config.schemaId} not found`);

      let connection: SavedConnection | undefined;
      if (config.exportFormat === 'DIRECT_SEED') {
        if (!config.connectionId) throw new Error('connectionId required for DIRECT_SEED');
        connection = await this.connections.find(config.connectionId, userId);
      }
      // New rows go in beside the ones that are there
      const beside = connection && (await this.connections.use(connection, (driver) => findExistingRows(driver, connection.row.dialect, schema.tables, jobId)));

      const rowsOf = (tableId: string): number => config.tableRowCounts[tableId] ?? config.batchSize;
      const tables = topologicalSort(schema.tables, schema.relationships);
      const totalRows = tables.reduce((sum, t) => sum + rowsOf(t.id), 0);
      const dialect = connection?.row.dialect ?? config.dialect ?? 'postgresql';
      const format = config.exportFormat === 'DIRECT_SEED' ? null : config.exportFormat;
      steps = this.runner.run({
        design: { tables: schema.tables, relationships: schema.relationships },
        options: {
          rows: Object.fromEntries(tables.map((t) => [t.id, rowsOf(t.id)])),
          seed: config.seed,
          locale: config.locale,
          today: config.today ? new Date(config.today) : undefined,
          realistic: config.realistic ?? false,
          difficult: config.difficult,
          facts: config.facts,
          beside,
        },
        dialect,
        file: format && { format, path },
      });

      // ── Generation phase ────────────────────────────────────────────────────
      let totalGenerated = 0;
      let step = await steps.next();
      while (!step.done && step.value.type !== 'made') {
        if (step.value.type !== 'table') throw new Error(`Unexpected step: ${step.value.type}`);
        const { tableId, tableName, rows } = step.value;
        totalGenerated += rows;
        this.gateway.emitProgress(jobId, {
          stage: 'generating',
          tableId,
          tableName,
          totalRowsGenerated: totalGenerated,
          totalRowsEstimated: totalRows,
          percentComplete: generatingPercent(totalGenerated, totalRows),
        });
        if (!(await this.patchJob(jobId, { rowsGenerated: totalGenerated }))) return;
        step = await steps.next();
      }
      // Rows that a fact enters twice come on top
      if (!step.done && step.value.type === 'made') totalGenerated = step.value.rows;

      // ── Export phase ────────────────────────────────────────────────────────
      this.gateway.emitProgress(jobId, {
        stage: 'formatting',
        totalRowsGenerated: totalGenerated,
        totalRowsEstimated: totalRows,
        percentComplete: 95,
      });

      let exportInfo: GenerationExportInfo;
      let report: GenerationReport;
      if (!format) {
        const into = connection!;
        this.gateway.emitProgress(jobId, { stage: 'seeding', totalRowsGenerated: totalGenerated, totalRowsEstimated: totalGenerated, percentComplete: 96 });
        report = await this.connections.use(into, (driver) => insertRows(driver, steps!));
        exportInfo = {
          format: 'DIRECT_SEED', fileName: '', fileSizeBytes: 0, downloadUrl: '',
          directSeed: { connectionId: into.row.id, tablesSeeded: tables.map((t) => t.name), rowsInserted: totalGenerated },
        };
      } else {
        const written = await steps.next();
        if (!written.done) throw new Error(`Unexpected step: ${written.value.type}`);
        report = written.value.report;
        isStray = true;
        await this.files.put(exportKey(jobId), path);
        exportInfo = {
          format,
          fileName: fileNameOf(schemaName, format),
          fileSizeBytes: written.value.fileSizeBytes,
          downloadUrl: `/api/generation/jobs/${jobId}/export`,
        };
      }

      const saved = await this.patchJob(jobId, {
        status: 'completed',
        rowsGenerated: totalGenerated,
        exportInfo,
        report: config.facts?.length || config.difficult ? report : null,
        completedAt: new Date(),
      });
      if (!saved) return;
      isStray = false;

      this.gateway.emitCompleted(jobId, { rowsGenerated: totalGenerated });
      this.logger.log(`Job ${jobId} completed — ${totalGenerated} rows`);
    } catch (err) {
      const message = (err as Error).message;
      this.logger.error(`Job ${jobId} failed: ${message}`);
      // A fact that can't be true is for the user to change
      if (!(err instanceof FactError)) reportError(err);
      reportToUser(userId, { type: 'Generation failed', message, where: 'generation' });
      await this.patchJob(jobId, {
        status: 'failed',
        errorInfo: { code: 'GENERATION_ERROR', message },
        completedAt: new Date(),
      });
      this.gateway.emitFailed(jobId, message);
      throw err;
    } finally {
      // Ends the thread, wherever the job stopped
      await steps?.return(undefined as never);
      await rm(path, { force: true });
      if (isStray) await this.files.delete(exportKey(jobId)).catch((err: Error) => this.logger.warn(`The file of job ${jobId} was not deleted: ${err.message}`));
    }
  }

  /** Returns false, and changes nothing, when the job is cancelled or gone. */
  private async patchJob(jobId: string, patch: Record<string, unknown>): Promise<boolean> {
    const updated = await this.db.db
      .update(generationJobs)
      .set(patch)
      .where(and(eq(generationJobs.id, jobId), ne(generationJobs.status, 'cancelled')))
      .returning({ id: generationJobs.id });
    return updated.length > 0;
  }
}

function fileNameOf(schemaName: string, format: 'SQL' | 'JSON' | 'CSV'): string {
  const extension = { SQL: 'sql', JSON: 'json', CSV: 'zip' }[format];
  return `${schemaName.replace(/\s+/g, '_')}_${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
}

/**
 * Runs the script a piece at a time, in its own transaction. When one fails,
 * closing the connection takes back those before it.
 */
async function insertRows(driver: IDbDriver, steps: AsyncGenerator<WorkStep, WorkResult>): Promise<GenerationReport> {
  let step = await steps.next();
  while (!step.done) {
    if (step.value.type !== 'sql') throw new Error(`Unexpected step: ${step.value.type}`);
    try {
      await driver.executeSql(step.value.sql);
    } catch (err) {
      if (!/duplicate/i.test((err as Error).message)) throw err;
      throw new ExpectedError(`A new row clashes with one the database already has, so nothing was added: ${(err as Error).message}`);
    }
    step = await steps.next();
  }
  const { report } = step.value;
  return { ...report, refusals: await tryRefusals(driver, report.refusals) };
}

/** Tries each row the database should refuse, and takes it out again if it does not. */
async function tryRefusals(driver: IDbDriver, checks: RefusalCheck[]): Promise<RefusalCheck[]> {
  const tried: RefusalCheck[] = [];
  for (const check of checks) {
    try {
      await driver.executeSql(`BEGIN;\n${check.sql}`);
      tried.push({ ...check, refused: false });
    } catch (err) {
      tried.push({ ...check, refused: true, message: (err as Error).message });
    } finally {
      await driver.executeSql('ROLLBACK;');
    }
  }
  return tried;
}
