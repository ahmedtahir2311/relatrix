import { pgTable, uuid, text, integer, timestamp, jsonb, pgEnum } from 'drizzle-orm/pg-core';
import {
  MIGRATION_FORMATS,
  MIGRATION_JOB_STATUSES,
  MIGRATION_MODES,
  type MigrationErrorInfo,
  type MigrationExportInfo,
  type MigrationJobConfig,
} from '@relatrix/contracts';
import { users } from './users';
import { schemas } from './schemas';

export const migrationJobStatusEnum = pgEnum('migration_job_status', MIGRATION_JOB_STATUSES);

export const migrationFormatEnum = pgEnum('migration_format', MIGRATION_FORMATS);

export const migrationModeEnum = pgEnum('migration_mode', MIGRATION_MODES);

export const migrationJobs = pgTable('migration_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  schemaId: uuid('schema_id').references(() => schemas.id, { onDelete: 'set null' }),
  // Denormalized for display after schema deletion
  schemaName: text('schema_name').notNull(),
  status: migrationJobStatusEnum('status').notNull().default('pending'),
  config: jsonb('config').notNull().$type<MigrationJobConfig>(),
  tablesApplied: integer('tables_applied').notNull().default(0),
  errorInfo: jsonb('error_info').$type<MigrationErrorInfo>(),
  exportInfo: jsonb('export_info').$type<StoredMigrationExportInfo>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
});

// ── Embedded JSON types ────────────────────────────────────────────────────────

/** The export as stored: the public part plus the SQL itself. */
export interface StoredMigrationExportInfo extends MigrationExportInfo {
  sql: string;
}

export type MigrationJob = typeof migrationJobs.$inferSelect;
export type NewMigrationJob = typeof migrationJobs.$inferInsert;
