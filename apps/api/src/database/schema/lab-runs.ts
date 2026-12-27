import { index, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { LAB_KINDS, LAB_STATUSES, type LabReport, type LabRun as LabRunResponse, type StartLabRunDto } from '@relatrix/contracts';
import { schemas } from './schemas';
import { users } from './users';

export const labKindEnum = pgEnum('lab_kind', LAB_KINDS);
export const labStatusEnum = pgEnum('lab_status', LAB_STATUSES);

export const labRuns = pgTable(
  'lab_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    schemaId: uuid('schema_id').references(() => schemas.id, { onDelete: 'set null' }),
    schemaName: text('schema_name').notNull(),
    kind: labKindEnum('kind').notNull(),
    status: labStatusEnum('status').notNull().default('pending'),
    config: jsonb('config').notNull().$type<StartLabRunDto>(),
    // Live runs: what it takes to tell the same story again, or to take it back
    script: jsonb('script').$type<LiveScript>(),
    progress: jsonb('progress').notNull().$type<LabRunResponse['progress']>().default({ percent: 0, message: 'Waiting' }),
    report: jsonb('report').$type<LabReport>(),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('lab_runs_user_id_created_at_idx').on(t.userId, t.createdAt)],
);

export interface LiveScript {
  start: string;
  end: string;
  seed: number;
  tag: string;
  rows: Record<string, number>;
  offsets: Record<string, number>;
  /** The design as it was, so that a later edit doesn't change the story. */
  design: unknown;
  /** How many of its changes were made. */
  done: number;
}

export type LabRun = typeof labRuns.$inferSelect;
