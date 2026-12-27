import { createHash } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { DrizzleService } from '../../database/drizzle.service';
import { migrationJobs } from '../../database/schema';
import type { StoredMigrationExportInfo } from '../../database/schema/migration-jobs';
import { ConnectionsService, type SavedConnection } from '../connections';
import { SchemaVersionsService } from '../schemas';
import { ExpectedError } from '../../common/error-tracking';
import { Paginated } from '../../common/paginated';
import { buildSQL, buildTableSql, commentText, type Design } from '@relatrix/engine';
import { compareDesign, type Comparison } from './compare/compare';
import { snapshotOf, toDesign } from './compare/design';
import { WRITERS } from './compare/writer';
import {
  replaceSchemaSchema,
  type CompareSchemaDto,
  type CreateMigrationJobDto,
  type PreviewMigrationDto,
  type DbDialect,
  type MigrationExportInfo,
  type MigrationJobConfig,
  type MigrationPreview,
  type SchemaComparison,
  type UpdateDatabaseDto,
} from '@relatrix/contracts';
import type { MigrationJobSummaryRow } from './migration.presenter';

type LoadedSchema = Parameters<SchemaVersionsService['keepDesign']>[0];

// Job responses leave out the stored SQL; only the download endpoint reads it.
const SUMMARY_COLS = {
  id: migrationJobs.id,
  schemaId: migrationJobs.schemaId,
  schemaName: migrationJobs.schemaName,
  status: migrationJobs.status,
  config: migrationJobs.config,
  tablesApplied: migrationJobs.tablesApplied,
  errorInfo: migrationJobs.errorInfo,
  exportInfo: sql<MigrationExportInfo | null>`(${migrationJobs.exportInfo} - 'sql')`,
  createdAt: migrationJobs.createdAt,
  completedAt: migrationJobs.completedAt,
} as const;

@Injectable()
export class MigrationService {
  constructor(
    private readonly db: DrizzleService,
    private readonly connections: ConnectionsService,
    private readonly versions: SchemaVersionsService,
  ) {}

  // ── Preview (no job record) ────────────────────────────────────────────────

  async preview(userId: string, dto: PreviewMigrationDto): Promise<MigrationPreview> {
    const schema = await this.loadSchema(dto.schemaId, userId);
    const { tables, relationships } = toDesign(schema);

    const sql = buildSQL(tables, relationships, {
      mode: dto.mode,
      schemaName: schema.name,
      dialect: dto.dialect,
    });

    const tableMap = new Map(tables.map((t) => [t.id, t]));
    // Each starts a line; safe mode may wrap one in a check, after a quote
    const totalStatements = sql.match(/^'?(CREATE|ALTER|DROP)\b/gm)?.length ?? 0;

    return {
      fullSql: sql,
      totalStatements,
      tables: schema.tables.map((t) => {
        const def = tableMap.get(t.id);
        return {
          tableId: t.id,
          tableName: t.name,
          sql: def
            ? buildTableSql(def, { dialect: dto.dialect, mode: dto.mode })
            : '',
        };
      }),
    };
  }

  // ── Create + run migration job ─────────────────────────────────────────────

  async create(userId: string, dto: CreateMigrationJobDto): Promise<MigrationJobSummaryRow> {
    const schema = await this.loadSchema(dto.schemaId, userId);

    // SQL_FILE names its dialect; DIRECT_APPLY uses the connection's
    const connection = dto.format === 'DIRECT_APPLY' ? await this.connections.find(dto.connectionId, userId) : undefined;
    const dialect = dto.format === 'SQL_FILE' ? dto.dialect : connection!.row.dialect;

    const { tables, relationships } = toDesign(schema);
    const script = buildSQL(tables, relationships, { mode: dto.mode, schemaName: schema.name, dialect });

    const job = await this.runJob(userId, schema, {
      config: { schemaId: dto.schemaId, format: dto.format, mode: dto.mode, dialect, connectionId: connection?.row.id },
      script,
      tables: schema.tables.map((t) => t.name),
      connection,
    });

    // Safe mode skips the tables that are already there, so after the first
    // time it says nothing about whether they match
    if (connection && (dto.mode === 'replace' || !(await this.versions.lastApplied(schema.id, userId, connection.databaseKey)))) {
      await this.keepApplied(schema, connection);
    }
    return job;
  }

  // ── Compare and update ─────────────────────────────────────────────────────

  async compare(userId: string, dto: CompareSchemaDto): Promise<SchemaComparison> {
    const schema = await this.loadSchema(dto.schemaId, userId);
    if (dto.versionId) {
      const { design } = await this.versions.getDesign(schema.id, dto.versionId, userId);
      const before = toDesign(replaceSchemaSchema.parse(design) as Design);
      return this.toComparison(schema, dto.dialect, compareDesign(toDesign(schema), snapshotOf(before, dto.dialect), before));
    }
    return this.compareWithConnection(schema, userId, await this.connections.find(dto.connectionId!, userId));
  }

  async update(userId: string, dto: UpdateDatabaseDto): Promise<MigrationJobSummaryRow> {
    const schema = await this.loadSchema(dto.schemaId, userId);
    const connection = await this.connections.find(dto.connectionId, userId);
    const comparison = await this.compareWithConnection(schema, userId, connection);

    if (comparison.fingerprint !== dto.fingerprint) {
      throw new ConflictException('The design or the database has changed since you compared them. Compare again.');
    }
    if (comparison.changes.length === 0) throw new BadRequestException('The database already matches the design.');
    if (!dto.allowDataLoss && comparison.changes.some((c) => c.risk === 'loses_data')) {
      throw new BadRequestException('This update deletes data. Confirm that first.');
    }

    let job: MigrationJobSummaryRow;
    try {
      job = await this.runJob(userId, schema, {
        config: { schemaId: schema.id, format: 'DIRECT_APPLY', mode: 'update', dialect: comparison.dialect, connectionId: connection.row.id },
        script: comparison.fullSql,
        tables: [...new Set(comparison.changes.map((c) => c.table))],
        connection,
      });
    } catch (err) {
      if (!(err instanceof ExpectedError)) throw err;
      throw new BadRequestException(
        comparison.dialect === 'postgresql'
          ? `The database refused the update, and nothing was changed: ${err.message}`
          : `The database refused part of the update: ${err.message}. MySQL can't undo the changes before that one. Compare again to see what is left.`,
      );
    }
    await this.keepApplied(schema, connection);
    return job;
  }

  private async compareWithConnection(schema: LoadedSchema, userId: string, connection: SavedConnection): Promise<SchemaComparison> {
    const [database, base] = await Promise.all([
      this.connections.readTables(connection),
      this.versions.lastApplied(schema.id, userId, connection.databaseKey),
    ]);
    return this.toComparison(schema, database.dialect, compareDesign(toDesign(schema), database, base && toDesign(replaceSchemaSchema.parse(base) as Design)));
  }

  private toComparison(schema: LoadedSchema, dialect: DbDialect, { changes, notes, statements }: Comparison): SchemaComparison {
    const header = `-- Generated by Relatrix Migration Engine\n-- Schema: ${commentText(schema.name)}\n-- Mode: update\n\n`;
    return {
      dialect,
      changes,
      notes,
      fullSql: statements.length > 0 ? header + WRITERS[dialect].script(statements) : '',
      fingerprint: createHash('sha256').update(statements.join('\n')).digest('hex'),
    };
  }

  private async keepApplied(schema: LoadedSchema, connection: SavedConnection): Promise<void> {
    await this.versions.keepDesign(schema, {
      reason: 'applied',
      label: `Applied to ${connection.row.name}`,
      databaseKey: connection.databaseKey,
    });
  }

  /** Records a job, runs its script on the connection if there is one, and keeps the script. */
  private async runJob(
    userId: string,
    schema: LoadedSchema,
    { config, script, tables, connection }: { config: MigrationJobConfig; script: string; tables: string[]; connection?: SavedConnection },
  ): Promise<MigrationJobSummaryRow> {
    const [job] = await this.db.db
      .insert(migrationJobs)
      .values({ userId, schemaId: schema.id, schemaName: schema.name, status: 'running', config })
      .returning();

    try {
      if (connection) await this.connections.run(connection, script);

      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const exportInfo: StoredMigrationExportInfo = {
        downloadUrl: `/api/migration/jobs/${job.id}/download`,
        fileName: `${schema.name.replace(/\s+/g, '_')}_${ts}.sql`,
        fileSizeBytes: Buffer.byteLength(script, 'utf8'),
        sql: script,
        dialect: config.dialect,
        tablesApplied: tables,
      };
      const [updated] = await this.db.db
        .update(migrationJobs)
        .set({ status: 'completed', tablesApplied: tables.length, exportInfo, completedAt: new Date() })
        .where(eq(migrationJobs.id, job.id))
        .returning();
      return updated;
    } catch (err) {
      await this.db.db
        .update(migrationJobs)
        .set({ status: 'failed', errorInfo: { message: (err as Error).message }, completedAt: new Date() })
        .where(eq(migrationJobs.id, job.id));
      throw err;
    }
  }

  // ── Job management ─────────────────────────────────────────────────────────

  async list(userId: string, offset: number, limit: number): Promise<Paginated<MigrationJobSummaryRow>> {
    const where = eq(migrationJobs.userId, userId);

    const [rows, [{ total }]] = await Promise.all([
      this.db.db
        .select(SUMMARY_COLS)
        .from(migrationJobs)
        .where(where)
        .orderBy(desc(migrationJobs.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(migrationJobs)
        .where(where),
    ]);

    return new Paginated(rows, { total, offset, limit });
  }

  async getOne(id: string, userId: string): Promise<MigrationJobSummaryRow> {
    const [job] = await this.db.db
      .select(SUMMARY_COLS)
      .from(migrationJobs)
      .where(and(eq(migrationJobs.id, id), eq(migrationJobs.userId, userId)))
      .limit(1);

    if (!job) throw new NotFoundException('Migration job not found');
    return job;
  }

  /** The export including its SQL, for the download endpoint. */
  async getExport(id: string, userId: string): Promise<StoredMigrationExportInfo | null> {
    const [job] = await this.db.db
      .select({ exportInfo: migrationJobs.exportInfo })
      .from(migrationJobs)
      .where(and(eq(migrationJobs.id, id), eq(migrationJobs.userId, userId)))
      .limit(1);

    if (!job) throw new NotFoundException('Migration job not found');
    return job.exportInfo;
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private async loadSchema(schemaId: string, userId: string): Promise<LoadedSchema> {
    const schema = await this.db.db.query.schemas.findFirst({
      where: (s, { eq: e }) => e(s.id, schemaId),
      with: {
        tables: { with: { columns: { orderBy: (c, { asc: a }) => [a(c.position)] } } },
        relationships: true,
      },
    });

    if (!schema) throw new NotFoundException('Schema not found');
    if (schema.userId !== userId) throw new ForbiddenException('Access denied');
    return schema;
  }
}
