import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { and, eq, ne } from 'drizzle-orm';
import { ExpectedError, reportError } from '../../common/error-tracking';
import { DrizzleService } from '../../database/drizzle.service';
import { generationJobs } from '../../database/schema';
import type { DbDialect, GenerationJobConfig, RefusalCheck } from '@relatrix/contracts';
import type { IDbDriver } from '../../integrations/target-db/db-driver.interface';
import type { StoredExportInfo } from '../../database/schema/generation-jobs';
import { ConnectionsService, type SavedConnection } from '../connections';
import { zipCsv } from './csv-zip';
import { findExistingRows } from './existing-rows';
import { GenerationGateway, generatingPercent } from './generation.gateway';
import { GENERATION_QUEUE, type GenerationJobData } from './generation.queue';
import { FactError, formatCSV, formatSQL, generateTables, topologicalSort, type GeneratedData, type TableDef } from '@relatrix/engine';

@Processor(GENERATION_QUEUE)
export class GenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(GenerationProcessor.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly gateway: GenerationGateway,
    private readonly connections: ConnectionsService,
  ) {
    super();
  }

  async process(job: Job<GenerationJobData>): Promise<void> {
    const { jobId, userId, config, schemaName } = job.data;

    // Each write to the job is refused once it is cancelled, so the work
    // stops at the next one
    if (!(await this.patchJob(jobId, { status: 'running', startedAt: new Date() }))) return;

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
      const sortedTables = topologicalSort(schema.tables, schema.relationships);
      const totalRows = sortedTables.reduce((sum, t) => sum + rowsOf(t.id), 0);
      let totalGenerated = 0;

      // ── Generation phase ────────────────────────────────────────────────────
      const steps = generateTables(schema, {
        rows: Object.fromEntries(sortedTables.map((t) => [t.id, rowsOf(t.id)])),
        seed: config.seed,
        locale: config.locale,
        today: config.today ? new Date(config.today) : undefined,
        realistic: config.realistic ?? false,
        difficult: config.difficult,
        facts: config.facts,
        beside,
      });
      let step = steps.next();
      while (!step.done) {
        const { table, rows } = step.value;
        totalGenerated += rows;

        this.gateway.emitProgress(jobId, {
          stage: 'generating',
          tableId: table.id,
          tableName: table.displayName,
          totalRowsGenerated: totalGenerated,
          totalRowsEstimated: totalRows,
          percentComplete: generatingPercent(totalGenerated, totalRows),
        });

        if (!(await this.patchJob(jobId, { rowsGenerated: totalGenerated }))) return;
        step = steps.next();
      }
      const { data: generatedData, report } = step.value;
      // Rows that a fact enters twice come on top
      totalGenerated = [...generatedData.values()].reduce((sum, rows) => sum + rows.length, 0);

      // ── Export phase ────────────────────────────────────────────────────────
      this.gateway.emitProgress(jobId, {
        stage: 'formatting',
        totalRowsGenerated: totalGenerated,
        totalRowsEstimated: totalRows,
        percentComplete: 95,
      });

      const { dialect, checks, ...exportInfo } = await this.buildExport(
        config,
        sortedTables,
        generatedData,
        schemaName,
        jobId,
        connection,
        (forDialect) => report(forDialect).refusals,
      );
      const made = config.facts?.length || config.difficult ? { ...report(dialect), ...(checks && { refusals: checks }) } : null;

      const saved = await this.patchJob(jobId, {
        status: 'completed',
        rowsGenerated: totalGenerated,
        exportInfo,
        report: made,
        completedAt: new Date(),
      });
      if (!saved) return;

      this.gateway.emitCompleted(jobId, { rowsGenerated: totalGenerated });
      this.logger.log(`Job ${jobId} completed — ${totalGenerated} rows`);
    } catch (err) {
      const message = (err as Error).message;
      this.logger.error(`Job ${jobId} failed: ${message}`);
      // A fact that can't be true is for the user to change
      if (!(err instanceof FactError)) reportError(err);
      await this.patchJob(jobId, {
        status: 'failed',
        errorInfo: { code: 'GENERATION_ERROR', message },
        completedAt: new Date(),
      });
      this.gateway.emitFailed(jobId, message);
      throw err;
    }
  }

  private async buildExport(
    config: GenerationJobConfig,
    tables: TableDef[],
    data: GeneratedData,
    schemaName: string,
    jobId: string,
    connection: SavedConnection | undefined,
    refusals: (dialect: DbDialect) => RefusalCheck[],
  ): Promise<StoredExportInfo & { dialect: DbDialect; checks?: RefusalCheck[] }> {
    const dialect = config.dialect ?? 'postgresql';
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const baseName = `${schemaName.replace(/\s+/g, '_')}_${ts}`;
    const downloadUrl = `/api/generation/jobs/${jobId}/export`;

    if (config.exportFormat === 'SQL') {
      const sql = formatSQL(tables, data, dialect);
      return {
        dialect,
        format: 'SQL',
        fileName: `${baseName}.sql`,
        fileSizeBytes: Buffer.byteLength(sql, 'utf8'),
        downloadUrl,
        sql,
      };
    }

    if (config.exportFormat === 'JSON') {
      const json: Record<string, unknown[]> = {};
      for (const t of tables) json[t.name] = data.get(t.id) ?? [];
      const jsonStr = JSON.stringify(json);
      return {
        dialect,
        format: 'JSON',
        fileName: `${baseName}.json`,
        fileSizeBytes: Buffer.byteLength(jsonStr, 'utf8'),
        downloadUrl,
        json,
      };
    }

    if (config.exportFormat === 'CSV') {
      const csv: Record<string, string> = {};
      for (const t of tables) {
        csv[t.name] = formatCSV(t, data.get(t.id) ?? []);
      }
      return {
        dialect,
        format: 'CSV',
        fileName: `${baseName}.zip`,
        fileSizeBytes: zipCsv(csv).length,
        downloadUrl,
        csv,
      };
    }

    if (config.exportFormat === 'DIRECT_SEED' && connection) {
      this.gateway.emitProgress(jobId, {
        stage: 'seeding',
        totalRowsGenerated: [...data.values()].reduce((s, r) => s + r.length, 0),
        totalRowsEstimated: [...data.values()].reduce((s, r) => s + r.length, 0),
        percentComplete: 96,
      });

      const to = connection.row.dialect;
      const checks = await this.connections.use(connection, async (driver) => {
        await driver.executeSql(formatSQL(tables, data, to)).catch((err: Error) => {
          if (!/duplicate/i.test(err.message)) throw err;
          throw new ExpectedError(`A new row clashes with one the database already has, so nothing was added: ${err.message}`);
        });
        return tryRefusals(driver, refusals(to));
      });

      const rowsInserted = tables.reduce((s, t) => s + (data.get(t.id)?.length ?? 0), 0);
      return {
        dialect: to,
        checks,
        format: 'DIRECT_SEED',
        fileName: '',
        fileSizeBytes: 0,
        downloadUrl: '',
        directSeed: {
          connectionId: connection.row.id,
          tablesSeeded: tables.map((t) => t.name),
          rowsInserted,
        },
      };
    }

    throw new Error(`Unknown export format: ${config.exportFormat}`);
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
