import { boolean, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users';

/** Keys that let a program, such as a coding assistant, act for a user within limits. */
export const accessKeys = pgTable(
  'access_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** SHA-256. The key itself is never stored. */
    keyHash: text('key_hash').notNull().unique(),
    keyEnd: text('key_end').notNull(),
    /** The user's when the key was made: a new password ends the key, like every session. */
    tokenVersion: integer('token_version').notNull(),
    /** Null: every schema of the user. */
    schemaIds: uuid('schema_ids').array(),
    canPropose: boolean('can_propose').notNull(),
    canGenerate: boolean('can_generate').notNull(),
    connectionIds: uuid('connection_ids').array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [index('access_keys_user_id_idx').on(t.userId)],
);

/** What each key was used for. It outlives the key. */
export const accessLog = pgTable(
  'access_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    keyName: text('key_name').notNull(),
    tool: text('tool').notNull(),
    detail: text('detail').notNull(),
    ok: boolean('ok').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('access_log_user_id_created_at_idx').on(t.userId, t.createdAt)],
);

export type AccessKeyRow = typeof accessKeys.$inferSelect;
export type AccessLogRow = typeof accessLog.$inferSelect;
