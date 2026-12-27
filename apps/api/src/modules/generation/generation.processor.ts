import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { and, eq, ne } from 'drizzle-orm';
import { reportError } from '../../common/error-tracking';
import { DrizzleService } from '../../database/drizzle.service';
import { generationJobs, dbConnections } from '../../database/schema';
import type { DbDialect, GenerationJobConfig, RefusalCheck } from '@relatrix/contracts';
import type { IDbDriver } from '../../integrations/target-db/db-driver.interface';
import type { StoredExportInfo } from '../../database/schema/generation-jobs';
import { DbDriverFactory } from '../../integrations/target-db/db-driver.factory';
import { GenerationGateway } from './generation.gateway';
import { GENERATION_QUEUE, type GenerationJobData } from './generation.queue';
import { FactError, formatCSV, formatSQL, generateTables, topologicalSort, type GeneratedData, type TableDef } from '@relatrix/engine';

@Processor(GENERATION_QUEUE)
export class GenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(GenerationProcessor.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly gateway: GenerationGateway,
    private readonly driverFactory: DbDriverFactory,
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
          percentComplete: Math.round((totalGenerated / Math.max(totalRows, 1)) * 90),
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
        userId,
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
    userId: string,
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
      let totalSize = 0;
      for (const t of tables) {
        const content = formatCSV(t, data.get(t.id) ?? []);
        csv[t.name] = content;
        totalSize += Buffer.byteLength(content, 'utf8');
      }
      return {
        dialect,
        format: 'CSV',
        fileName: `${baseName}.csv`,
        fileSizeBytes: totalSize,
        downloadUrl,
        csv,
      };
    }

    if (config.exportFormat === 'DIRECT_SEED') {
      if (!config.connectionId) throw new Error('connectionId required for DIRECT_SEED');

      const [conn] = await this.db.db
        .select()
        .from(dbConnections)
        .where(and(eq(dbConnections.id, config.connectionId), eq(dbConnections.userId, userId)))
        .limit(1);

      if (!conn) throw new Error('Connection not found');

      this.gateway.emitProgress(jobId, {
        stage: 'seeding',
        totalRowsGenerated: [...data.values()].reduce((s, r) => s + r.length, 0),
        totalRowsEstimated: [...data.values()].reduce((s, r) => s + r.length, 0),
        percentComplete: 96,
      });

      const driver = await this.driverFactory.createFromConnection(conn);
      const sql = formatSQL(tables, data, conn.dialect);
      let checks: RefusalCheck[];
      try {
        await driver.executeSql(sql);
        checks = await tryRefusals(driver, refusals(conn.dialect));
      } finally {
        await driver.disconnect().catch(() => undefined);
      }

      const rowsInserted = tables.reduce((s, t) => s + (data.get(t.id)?.length ?? 0), 0);
      return {
        dialect: conn.dialect,
        checks,
        format: 'DIRECT_SEED',
        fileName: '',
        fileSizeBytes: 0,
        downloadUrl: '',
        directSeed: {
          connectionId: config.connectionId,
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
