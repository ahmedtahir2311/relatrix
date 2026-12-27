import { index, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { PROPOSAL_STATUSES, type ProposedChange } from '@relatrix/contracts';
import { accessKeys } from './access-keys';
import { schemas } from './schemas';

export const proposalStatusEnum = pgEnum('proposal_status', PROPOSAL_STATUSES);

/** Changes to a design that wait for its owner's yes or no. */
export const proposals = pgTable(
  'proposals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schemaId: uuid('schema_id')
      .notNull()
      .references(() => schemas.id, { onDelete: 'cascade' }),
    accessKeyId: uuid('access_key_id').references(() => accessKeys.id, { onDelete: 'set null' }),
    keyName: text('key_name').notNull(),
    change: jsonb('change').notNull().$type<ProposedChange>(),
    status: proposalStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [index('proposals_schema_id_status_idx').on(t.schemaId, t.status)],
);

export type ProposalRow = typeof proposals.$inferSelect;
