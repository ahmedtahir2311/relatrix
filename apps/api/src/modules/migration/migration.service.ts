import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { DrizzleService } from '../../database/drizzle.service';
import { migrationJobs, dbConnections } from '../../database/schema';
import type { StoredMigrationExportInfo } from '../../database/schema/migration-jobs';
import { DbDriverFactory } from '../../integrations/target-db/db-driver.factory';
import { Paginated } from '../../common/paginated';
import { buildSQL, buildTableSql } from './sql-builder';
import type { TableDef, RelationshipDef } from './sql-builder';
import {
  type CreateMigrationJobDto,
  type PreviewMigrationDto,
  type DbDialect,
  type MigrationExportInfo,
  type MigrationPreview,
} from '@relatrix/contracts';
import type { MigrationJobSummaryRow } from './migration.presenter';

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
    private readonly driverFactory: DbDriverFactory,
  ) {}

  // ── Preview (no job record) ────────────────────────────────────────────────

  async preview(userId: string, dto: PreviewMigrationDto): Promise<MigrationPreview> {
    const schema = await this.loadSchema(dto.schemaId, userId);
    const { tables, relationships } = this.extractDefs(schema);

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
    let dialect: DbDialect;
    let connectionId: string | undefined;
    if (dto.format === 'SQL_FILE') {
      dialect = dto.dialect;
    } else {
      connectionId = dto.connectionId;
      const [conn] = await this.db.db
        .select({ dialect: dbConnections.dialect })
        .from(dbConnections)
        .where(and(eq(dbConnections.id, dto.connectionId), eq(dbConnections.userId, userId)))
        .limit(1);
      if (!conn) throw new NotFoundException('Connection not found');
      dialect = conn.dialect;
    }

    const { tables, relationships } = this.extractDefs(schema);
    const generatedSql = buildSQL(tables, relationships, {
      mode: dto.mode,
      schemaName: schema.name,
      dialect,
    });

    const config = {
      schemaId: dto.schemaId,
      format: dto.format,
      mode: dto.mode,
      dialect,
      connectionId,
    };

    // Create job record
    const [job] = await this.db.db
      .insert(migrationJobs)
      .values({
        userId,
        schemaId: dto.schemaId,
        schemaName: schema.name,
        status: 'running',
        config,
      })
      .returning();

    try {
      if (connectionId) {
        await this.applyToConnection(connectionId, userId, generatedSql);
      }

      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `${schema.name.replace(/\s+/g, '_')}_${ts}.sql`;
      const exportInfo: StoredMigrationExportInfo = {
        downloadUrl: `/api/migration/jobs/${job.id}/download`,
        fileName,
        fileSizeBytes: Buffer.byteLength(generatedSql, 'utf8'),
        sql: generatedSql,
        dialect,
        tablesApplied: schema.tables.map((t) => t.name),
      };

      const [updated] = await this.db.db
        .update(migrationJobs)
        .set({
          status: 'completed',
          tablesApplied: schema.tables.length,
          exportInfo,
          completedAt: new Date(),
        })
        .where(eq(migrationJobs.id, job.id))
        .returning();

      return updated;
    } catch (err) {
      await this.db.db
        .update(migrationJobs)
        .set({
          status: 'failed',
          errorInfo: { message: (err as Error).message },
          completedAt: new Date(),
        })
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

  private async applyToConnection(
    connectionId: string,
    userId: string,
    generatedSql: string,
  ): Promise<void> {
    const [conn] = await this.db.db
      .select()
      .from(dbConnections)
      .where(and(eq(dbConnections.id, connectionId), eq(dbConnections.userId, userId)))
      .limit(1);

    if (!conn) throw new NotFoundException('Connection not found');

    const driver = await this.driverFactory.createFromConnection(conn);
    try {
      await driver.executeSql(generatedSql);
    } finally {
      await driver.disconnect().catch(() => undefined);
    }
  }

  private async loadSchema(schemaId: string, userId: string) {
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

  private extractDefs(schema: Awaited<ReturnType<typeof this.loadSchema>>) {
    const tables: TableDef[] = schema.tables.map((t) => ({
      id: t.id,
      name: t.name,
      displayName: t.displayName,
      columns: t.columns.map((c) => ({
        id: c.id,
        name: c.name,
        dataType: c.dataType,
        isPrimaryKey: c.isPrimaryKey,
        isNullable: c.isNullable,
        isUnique: c.isUnique,
        isForeignKey: c.isForeignKey,
        defaultValue: c.defaultValue,
      })),
    }));

    const relationships: RelationshipDef[] = schema.relationships.map((r) => ({
      id: r.id,
      sourceTableId: r.sourceTableId,
      sourceColumnId: r.sourceColumnId,
      targetTableId: r.targetTableId,
      targetColumnId: r.targetColumnId,
      onDelete: r.onDelete,
    }));

    return { tables, relationships };
  }
}
