import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { VERSION_REASONS, type ReplaceSchemaDto } from '@relatrix/contracts';
import { schemas } from './schemas';

export const schemaVersionReasonEnum = pgEnum('schema_version_reason', VERSION_REASONS);

/** A whole design as it was at one moment. Rows are never changed. */
export const schemaVersions = pgTable(
  'schema_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schemaId: uuid('schema_id')
      .notNull()
      .references(() => schemas.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    reason: schemaVersionReasonEnum('reason').notNull(),
    label: text('label').notNull(),
    // The database that matched this design then (SavedConnection.databaseKey).
    // Not a connection ID: one that is pointed at another database must not count.
    databaseKey: text('database_key'),
    design: jsonb('design').notNull().$type<ReplaceSchemaDto>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('schema_versions_schema_id_created_at_idx').on(t.schemaId, t.createdAt)],
);

export type SchemaVersion = typeof schemaVersions.$inferSelect;
