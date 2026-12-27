import { pgTable, uuid, text, integer, timestamp, jsonb, pgEnum } from 'drizzle-orm/pg-core';
import {
  EXPORT_FORMATS,
  GENERATION_JOB_STATUSES,
  type GenerationErrorInfo,
  type GenerationEstimate,
  type GenerationExportInfo,
  type GenerationJobConfig,
  type GenerationReport,
} from '@relatrix/contracts';
import { users } from './users';
import { schemas } from './schemas';

export const generationJobStatusEnum = pgEnum('generation_job_status', GENERATION_JOB_STATUSES);

export const exportFormatEnum = pgEnum('export_format', EXPORT_FORMATS);

export const generationJobs = pgTable('generation_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  schemaId: uuid('schema_id').references(() => schemas.id, { onDelete: 'set null' }),
  // Denormalized — keeps display info even after schema deletion
  schemaName: text('schema_name').notNull(),
  status: generationJobStatusEnum('status').notNull().default('pending'),
  config: jsonb('config').notNull().$type<GenerationJobConfig>(),
  estimate: jsonb('estimate').$type<GenerationEstimate>(),
  rowsGenerated: integer('rows_generated').notNull().default(0),
  rowsEstimated: integer('rows_estimated').notNull().default(0),
  exportInfo: jsonb('export_info').$type<StoredExportInfo>(),
  // Only when there is something to report: facts, or difficult data
  report: jsonb('report').$type<GenerationReport>(),
  errorInfo: jsonb('error_info').$type<GenerationErrorInfo>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
});

// ── Embedded JSON types ────────────────────────────────────────────────────────

/**
 * The export as stored: the public part plus the file content (MVP: kept in
 * the row; production would use object storage). Only the download endpoint
 * reads the content; job responses leave it out.
 */
export interface StoredExportInfo extends GenerationExportInfo {
  sql?: string;
  json?: Record<string, unknown[]>;
  csv?: Record<string, string>;
}

/** Content keys of StoredExportInfo, which job responses must not include. */
export const EXPORT_CONTENT_KEYS = ['sql', 'json', 'csv'] as const;

export type GenerationJob = typeof generationJobs.$inferSelect;
export type NewGenerationJob = typeof generationJobs.$inferInsert;
