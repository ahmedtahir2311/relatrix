import { z } from 'zod';
import {
  DB_DIALECTS,
  MIGRATION_MODES,
  paginationQuerySchema,
  type DbDialect,
  type MigrationFormat,
  type MigrationJobStatus,
  type MigrationMode,
} from './common';

export const previewMigrationSchema = z.object({
  schemaId: z.uuid(),
  dialect: z.enum(DB_DIALECTS).default('postgresql'),
  mode: z.enum(MIGRATION_MODES).default('safe'),
});
export type PreviewMigrationRequest = z.input<typeof previewMigrationSchema>;
export type PreviewMigrationDto = z.output<typeof previewMigrationSchema>;

/**
 * SQL_FILE needs the dialect to write. DIRECT_APPLY takes it from the
 * connection, so it needs the connection instead.
 */
export const createMigrationJobSchema = z.discriminatedUnion('format', [
  z.object({
    format: z.literal('SQL_FILE'),
    schemaId: z.uuid(),
    mode: z.enum(MIGRATION_MODES).default('safe'),
    dialect: z.enum(DB_DIALECTS, { error: 'dialect is required for SQL_FILE format' }),
  }),
  z.object({
    format: z.literal('DIRECT_APPLY'),
    schemaId: z.uuid(),
    mode: z.enum(MIGRATION_MODES).default('safe'),
    connectionId: z.uuid({ error: 'connectionId is required for DIRECT_APPLY' }),
  }),
]);
export type CreateMigrationJobRequest = z.input<typeof createMigrationJobSchema>;
export type CreateMigrationJobDto = z.output<typeof createMigrationJobSchema>;

/**
 * Body of POST /migration/compare. With a connection: what would make that
 * database match the design. With a version: what changed in the design since.
 */
export const compareSchemaSchema = z
  .object({
    schemaId: z.uuid(),
    connectionId: z.uuid().optional(),
    versionId: z.uuid().optional(),
    /** The SQL to write for a version. A connection has its own. */
    dialect: z.enum(DB_DIALECTS).default('postgresql'),
  })
  .refine((d) => (d.connectionId === undefined) !== (d.versionId === undefined), {
    error: 'Compare with either a connection or a version',
    path: ['connectionId'],
  });
export type CompareSchemaRequest = z.input<typeof compareSchemaSchema>;
export type CompareSchemaDto = z.output<typeof compareSchemaSchema>;

/** Body of POST /migration/update: change a database's tables to match the design. */
export const updateDatabaseSchema = z.object({
  schemaId: z.uuid(),
  connectionId: z.uuid({ error: 'Select a connection' }),
  /** From the comparison the user reviewed. The update is refused if the changes are different now. */
  fingerprint: z.string().min(1),
  /** Must be true when any change deletes data. */
  allowDataLoss: z.boolean().default(false),
});
export type UpdateDatabaseRequest = z.input<typeof updateDatabaseSchema>;
export type UpdateDatabaseDto = z.output<typeof updateDatabaseSchema>;

export const listMigrationJobsQuerySchema = paginationQuerySchema;

// ── Responses ────────────────────────────────────────────────────────────────

export interface MigrationTablePreview {
  tableId: string;
  tableName: string;
  sql: string;
}

export interface MigrationPreview {
  tables: MigrationTablePreview[];
  totalStatements: number;
  fullSql: string;
}

/**
 * safe: can't fail or lose anything because of the rows. may_fail: the
 * database refuses it if a row doesn't fit. loses_data: deletes something.
 */
export type ChangeRisk = 'safe' | 'may_fail' | 'loses_data';

export interface SchemaChange {
  table: string;
  column?: string;
  /** What happens, in words. */
  summary: string;
  risk: ChangeRisk;
  /** Why it is risky, or what else to know. */
  warning?: string;
}

export interface SchemaComparison {
  dialect: DbDialect;
  changes: SchemaChange[];
  /** Differences that are left alone, and why. */
  notes: string[];
  /** Empty when there are no changes. */
  fullSql: string;
  /** Identifies these changes; send it back to apply them. */
  fingerprint: string;
}

export interface MigrationJobConfig {
  schemaId: string;
  format: MigrationFormat;
  /** update: ALTER statements for the differences, from POST /migration/update. */
  mode: MigrationMode | 'update';
  dialect: DbDialect;
  connectionId?: string;
}

/** Download the SQL with GET downloadUrl (authenticated). */
export interface MigrationExportInfo {
  downloadUrl: string;
  fileName: string;
  fileSizeBytes: number;
  dialect: DbDialect;
  /** Names of the tables in the file. */
  tablesApplied: string[];
}

export interface MigrationErrorInfo {
  message: string;
  tableName?: string;
}

export interface MigrationJob {
  id: string;
  /** Null once the schema has been deleted; schemaName is kept. */
  schemaId: string | null;
  schemaName: string;
  status: MigrationJobStatus;
  config: MigrationJobConfig;
  tablesApplied: number;
  errorInfo: MigrationErrorInfo | null;
  exportInfo: MigrationExportInfo | null;
  createdAt: string;
  completedAt: string | null;
}
