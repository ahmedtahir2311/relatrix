import { z } from 'zod';
import { paginationQuerySchema } from './common';

// Runs that test a design against its data, in the background. All but "live"
// work in a throwaway PostgreSQL database that Relatrix makes and drops.

export const LAB_KINDS = ['rehearsal', 'queries', 'tenants', 'live'] as const;
export type LabKind = (typeof LAB_KINDS)[number];

export const LAB_STATUSES = ['pending', 'running', 'completed', 'failed', 'cancelled'] as const;
export type LabStatus = (typeof LAB_STATUSES)[number];

/** Most rows a throwaway database gets in one table. */
export const MAX_LAB_ROWS = 1_000_000;
/** How much bigger the data gets at each step of a query run. */
export const QUERY_SCALES = [1, 10, 100] as const;

/** Real seconds to made-up seconds. */
export const LIVE_SPEEDS = { 1: 'As it happens', 60: 'A minute each second', 600: 'Ten minutes each second', 3600: 'An hour each second' } as const;
export const LIVE_RHYTHMS = { steady: 'Steady', business: 'Quiet nights, busy Fridays', sale: 'A sale in the middle' } as const;
export type LiveRhythm = keyof typeof LIVE_RHYTHMS;

const rehearsalSchema = z.object({
  kind: z.literal('rehearsal'),
  schemaId: z.uuid(),
  /** The database to rehearse for. Its table sizes are used, and nothing in it changes. */
  connectionId: z.uuid().optional(),
  /** Or a kept version to start from, */
  versionId: z.uuid().optional(),
  /** with this many rows in each table. */
  rows: z.number().int().min(100).max(MAX_LAB_ROWS).default(100_000),
  /** Count the rows in the real database that a new rule would refuse. */
  checkRows: z.boolean().default(true),
});

const queriesSchema = z.object({
  kind: z.literal('queries'),
  schemaId: z.uuid(),
  queries: z.array(z.string().trim().min(1, 'Write a query').max(10_000)).min(1, 'Add a query').max(10),
  /** Rows in each table at the first step. */
  rows: z.number().int().min(100).max(10_000).default(1_000),
});

const tenantsSchema = z.object({
  kind: z.literal('tenants'),
  schemaId: z.uuid(),
  /** The table whose rows are the tenants, such as workspaces. */
  tenantTableId: z.uuid('Choose the table of tenants'),
  /** How the app tells the database who is asking. */
  identity: z.enum(['setting', 'supabase']).default('setting'),
  settingName: z.string().regex(/^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)+$/i, 'It looks like app.tenant_id').default('app.tenant_id'),
  /** Take the policies from a database, */
  connectionId: z.uuid().optional(),
  /** or from this SQL. With neither, there are none. */
  policies: z.string().max(100_000).optional(),
});

const liveSchema = z.object({
  kind: z.literal('live'),
  schemaId: z.uuid(),
  connectionId: z.uuid('Select a connection'),
  minutes: z.number().int().min(1).max(60).default(5),
  speed: z.union([z.literal(1), z.literal(60), z.literal(600), z.literal(3600)]).default(3600),
  /** New rows for each real minute, on average. */
  rowsPerMinute: z.number().int().min(10).max(600).default(120),
  rhythm: z.enum(Object.keys(LIVE_RHYTHMS) as LiveRhythm[]).default('business'),
  seed: z.number().int().optional(),
});

/** Body of POST /lab/runs. */
export const startLabRunSchema = z
  .discriminatedUnion('kind', [rehearsalSchema, queriesSchema, tenantsSchema, liveSchema])
  .refine((d) => d.kind !== 'rehearsal' || (d.connectionId === undefined) !== (d.versionId === undefined), {
    error: 'Choose a database or a version to start from',
    path: ['connectionId'],
  });
export type StartLabRunRequest = z.input<typeof startLabRunSchema>;
export type StartLabRunDto = z.output<typeof startLabRunSchema>;
export type LabConfig<K extends LabKind> = Extract<StartLabRunDto, { kind: K }>;

export const listLabRunsQuerySchema = paginationQuerySchema.extend({
  schemaId: z.uuid().optional(),
  kind: z.enum(LAB_KINDS).optional(),
});
export type ListLabRunsQuery = z.input<typeof listLabRunsQuerySchema>;
export type ListLabRunsDto = z.output<typeof listLabRunsQuerySchema>;

// ── Reports ──────────────────────────────────────────────────────────────────

export type Blocking = 'reads and writes' | 'writes';

export interface RehearsedStatement {
  sql: string;
  ms: number;
  /** What nobody else can do from here until the end of the transaction. */
  blocks: Array<{ table: string; what: Blocking }>;
  error?: string;
}

export interface RehearsedRun {
  statements: RehearsedStatement[];
  totalMs: number;
  /** The longest that a read, and a write, of another connection had to wait. */
  longestReadMs: number;
  longestWriteMs: number;
}

export interface RehearsalReport {
  kind: 'rehearsal';
  /** Rows in the throwaway copy, and in the real table when known. */
  tables: Array<{ name: string; rows: number; realRows: number | null }>;
  direct: RehearsedRun;
  /** The same changes in steps that block less. Null when there is nothing to gain. */
  safer: RehearsedRun | null;
  /** What no other order of steps can fix, in words. */
  advice: string[];
  /** Null when there is no way back in SQL. */
  back: (RehearsedRun & { warnings: string[] }) | null;
  /** Rows of the real database that a new rule would refuse. count is null when counting took too long. */
  badRows: Array<{ table: string; column: string; rule: string; count: number | null; sql: string }>;
}

export interface QueryPoint {
  scale: number;
  /** Null when it ran out of time. */
  ms: number | null;
}

export interface QueriesReport {
  kind: 'queries';
  /** Rows in all tables together at each step. */
  sizes: Array<{ scale: number; rows: number }>;
  queries: Array<{ sql: string; points: QueryPoint[]; fullScans: string[]; error?: string }>;
  /** Only indexes that were tried and helped. */
  indexes: Array<{ table: string; columns: string[]; sql: string; sizeBytes: number; helps: Array<{ query: number; beforeMs: number | null; afterMs: number }> }>;
  /** Tables read from start to end by a slow query, for the canvas. */
  slowTableIds: string[];
  timeLimitMs: number;
}

export type TenantAction = 'read' | 'add' | 'change' | 'delete' | 'give away';

export interface TenantsReport {
  kind: 'tenants';
  tables: Array<{
    name: string;
    /** How a row leads to its tenant: "invoices → subscriptions → workspaces". Null when it does not. */
    path: string | null;
    leaks: TenantAction[];
    /** False when a tenant can't even read its own rows. */
    ownRowsVisible: boolean;
    /** The rule that closes the leaks. */
    fix: string | null;
  }>;
  /** Whether the same tests found nothing once every fix was in. Null when there was nothing to fix. */
  fixesWork: boolean | null;
  notes: string[];
}

export interface LiveReport {
  kind: 'live';
  inserted: number;
  updated: number;
  refused: number;
  /** What the database said to the first one it refused. */
  firstError: string | null;
  /** The made-up time it has got to. */
  clock: string;
  /** The latest changes, newest first. */
  recent: string[];
  rewound: boolean;
}

export type LabReport = RehearsalReport | QueriesReport | TenantsReport | LiveReport;

export interface LabRun {
  id: string;
  kind: LabKind;
  schemaId: string | null;
  schemaName: string;
  status: LabStatus;
  config: StartLabRunDto;
  progress: { percent: number; message: string };
  /** A live run has one from the start. The others have one at the end. */
  report: LabReport | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

/** GET /lab */
export interface LabInfo {
  /** Whether this server can make throwaway databases. Live runs work without. */
  sandbox: boolean;
}
