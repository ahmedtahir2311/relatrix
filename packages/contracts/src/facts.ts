import { z } from 'zod';

// What a user can say should be true of generated data. The rows are then made
// to fit, and the job comes with an answer key to check a report against.
// Tables and columns are named by ID.

export const MAX_FACTS = 10;

export const factSchema = z.discriminatedUnion('type', [
  /** The rows, or the sum of an amount, change by this much every month. */
  z.object({
    type: z.literal('growth'),
    tableId: z.uuid(),
    /** Null counts rows. */
    amountColumnId: z.uuid().nullable().default(null),
    percent: z.number().min(-50).max(100),
    months: z.number().int().min(2).max(24),
  }),
  /** Exactly this share of the rows has a date in a column that may be empty, e.g. cancelled_at. */
  z.object({ type: z.literal('share'), tableId: z.uuid(), columnId: z.uuid(), percent: z.number().min(0).max(100) }),
  /** One parent has this share of all children, and more than any other: the best seller. */
  z.object({ type: z.literal('top'), linkColumnId: z.uuid(), percent: z.number().min(1).max(90) }),
  // Hidden cases, for a report or a check to find
  /** Rows that were entered twice, seconds apart. */
  z.object({ type: z.literal('duplicate'), tableId: z.uuid(), count: z.number().int().min(1).max(50) }),
  /** One parent with this many children within an hour, as in card testing. */
  z.object({ type: z.literal('burst'), linkColumnId: z.uuid(), count: z.number().int().min(5).max(200) }),
  /** One day without rows, when every day around it has some. */
  z.object({ type: z.literal('missing_day'), tableId: z.uuid() }),
]);
export type Fact = z.output<typeof factSchema>;
export type FactType = Fact['type'];

// ── What a job reports about its rows ────────────────────────────────────────

/** A question with the right answer. Running the SQL on the generated rows gives `rows`. */
export interface Answer {
  type: FactType;
  question: string;
  columns: string[];
  rows: string[][];
  sql: string;
}

/** A row that is meant to be hard to handle. */
export interface DifficultRow {
  table: string;
  /** The primary key, or nothing when the table has none. */
  key: Record<string, string>;
  column: string;
  /** What it tests, in words. */
  test: string;
}

/** A row that the database must refuse. */
export interface RefusalCheck {
  table: string;
  test: string;
  sql: string;
  /** Only when the rows went into a database: whether it did refuse. */
  refused?: boolean;
  /** What the database said. */
  message?: string;
}

/** GET /generation/jobs/:id/report */
export interface GenerationReport {
  answers: Answer[];
  /** At most MAX_LISTED_ROWS of them. */
  difficult: DifficultRow[];
  difficultTotal: number;
  refusals: RefusalCheck[];
}
export const MAX_LISTED_ROWS = 1_000;
