import { jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { INTEGRATION_KINDS, type AiIntegration, type SandboxIntegration } from '@relatrix/contracts';
import { users } from './users';

export const integrationKindEnum = pgEnum('integration_kind', INTEGRATION_KINDS);

/** What a user connected: at most one of each kind. */
export const integrations = pgTable(
  'integrations',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: integrationKindEnum('kind').notNull(),
    /** The part that may be shown. */
    details: jsonb('details').$type<Omit<AiIntegration, 'savedAt'> | Omit<SandboxIntegration, 'savedAt'>>().notNull(),
    /** An API key, or an address with its password. */
    secretEncrypted: text('secret_encrypted').notNull(),
    savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind] })],
);

export type Integration = typeof integrations.$inferSelect;
