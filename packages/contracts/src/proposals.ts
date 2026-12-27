import { z } from 'zod';
import { applyStatements, type DdlResult } from './apply-ddl';
import { FAKE_DATA, fakeDataFor, findColumns } from './assistant';
import { parseDdl } from './ddl-parser';
import type { NewId } from './ids';
import { replaceSchemaSchema, type Schema } from './schemas';

export const PROPOSAL_STATUSES = ['pending', 'accepted', 'refused'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** Most that can wait for an answer on one schema. */
export const MAX_PENDING_PROPOSALS = 20;

const proposedFakeDataSchema = z.object({
  table: z.string().max(63),
  column: z.string().max(63),
  values: z.array(z.string().max(200)).max(100).nullable().default(null).describe('Values to pick from, for a text column with a few possible values'),
  provider: z.enum(FAKE_DATA).nullable().default(null).describe('What kind of fake value to make'),
});

/** What an assistant sends. The SQL changes the design; it never runs on a database. */
export const proposedChangeSchema = z
  .object({
    summary: z.string().trim().min(1).max(300).describe('What changes and why, in one or two plain sentences. The user reads this to decide.'),
    sql: z.string().max(50_000).default('').describe('CREATE TABLE, ALTER TABLE and DROP TABLE statements, in PostgreSQL. Foreign keys become relationships.'),
    fakeData: z.array(proposedFakeDataSchema).max(200).default([]).describe('What generated values should look like, for columns whose name does not say it'),
  })
  .refine((p) => p.sql.trim() !== '' || p.fakeData.length > 0, { error: 'Give sql, fakeData or both' });
export type ProposedChange = z.output<typeof proposedChangeSchema>;

/** Body of POST /proposals/:id/decision. Save the schema with the change in it first. */
export const decideProposalSchema = z.object({ accept: z.boolean() });
export type DecideProposalRequest = z.input<typeof decideProposalSchema>;
export type DecideProposalDto = z.output<typeof decideProposalSchema>;

/** GET /schemas/:id/proposals: those that wait for an answer, oldest first. */
export interface Proposal extends ProposedChange {
  id: string;
  schemaId: string;
  /** The name of the key it came with. */
  from: string;
  status: ProposalStatus;
  createdAt: string;
  decidedAt: string | null;
}

/**
 * The schema with a proposed change in it, and what each part does. The API
 * checks a proposal with it and the web app adds one with it, so what the user
 * is shown is what they get.
 */
export function applyProposal(before: Schema, { sql, fakeData }: Pick<ProposedChange, 'sql' | 'fakeData'>, newId?: NewId): DdlResult {
  const result = applyStatements(before, parseDdl(sql), { newId, plainDefaults: true });
  for (const item of fakeData) {
    const at = `${item.table}.${item.column}`;
    const column = findColumns(result.schema, item.table, [item.column])?.columns[0];
    const provider = column && fakeDataFor(column, item);
    if (!column) result.lines.push({ type: 'error', message: `${at} is not in this schema` });
    else if (!provider) result.lines.push({ type: 'error', message: `That fake data does not fit ${at}` });
    else if (provider !== column.fakerProvider) {
      column.fakerProvider = provider;
      result.changed = true;
      result.lines.push({ type: 'ok', message: `Fake data for ${at}: ${provider.replace(/^list:/, '').replaceAll(',', ', ')}` });
    }
  }
  if (result.changed) {
    const fits = replaceSchemaSchema.safeParse(result.schema);
    if (!fits.success) return { schema: before, changed: false, lines: [{ type: 'error', message: fits.error.issues[0].message }] };
  }
  return result;
}
