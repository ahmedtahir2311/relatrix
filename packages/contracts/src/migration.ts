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

export interface MigrationJobConfig {
  schemaId: string;
  format: MigrationFormat;
  mode: MigrationMode;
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
