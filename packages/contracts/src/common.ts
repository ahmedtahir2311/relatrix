import { z } from 'zod';

// ── Enumerations ─────────────────────────────────────────────────────────────
// The database enums in apps/api/src/database/schema are built from these
// lists, so changing one here needs a database migration.

export const DATA_TYPES = [
  'VARCHAR',
  'TEXT',
  'INTEGER',
  'BIGINT',
  'DECIMAL',
  'BOOLEAN',
  'TIMESTAMP',
  'DATE',
  'UUID',
  'SERIAL',
  'JSON',
] as const;
export type DataType = (typeof DATA_TYPES)[number];

/**
 * Whether a foreign key column can reference a key column. The types must be
 * equal, except that SERIAL is an INTEGER that numbers itself: a column that
 * references one is a plain INTEGER.
 */
export function canReference(foreignKey: DataType, key: DataType): boolean {
  return foreignKey === key || (foreignKey === 'INTEGER' && key === 'SERIAL');
}

export const RELATIONSHIP_TYPES = ['ONE_TO_ONE', 'ONE_TO_MANY', 'MANY_TO_MANY'] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const ON_DELETE_ACTIONS = ['CASCADE', 'SET_NULL', 'RESTRICT', 'NO_ACTION'] as const;
export type OnDeleteAction = (typeof ON_DELETE_ACTIONS)[number];

export const DB_DIALECTS = ['postgresql', 'mysql'] as const;
export type DbDialect = (typeof DB_DIALECTS)[number];

export const CONNECTION_STATUSES = ['untested', 'ok', 'failed'] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export const EXPORT_FORMATS = ['SQL', 'CSV', 'JSON', 'DIRECT_SEED'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const GENERATION_JOB_STATUSES = ['pending', 'running', 'completed', 'failed', 'cancelled'] as const;
export type GenerationJobStatus = (typeof GENERATION_JOB_STATUSES)[number];

export const MIGRATION_FORMATS = ['SQL_FILE', 'DIRECT_APPLY'] as const;
export type MigrationFormat = (typeof MIGRATION_FORMATS)[number];

/** safe: CREATE TABLE IF NOT EXISTS. replace: DROP TABLE IF EXISTS, then CREATE TABLE. */
export const MIGRATION_MODES = ['safe', 'replace'] as const;
export type MigrationMode = (typeof MIGRATION_MODES)[number];

export const MIGRATION_JOB_STATUSES = ['pending', 'running', 'completed', 'failed'] as const;
export type MigrationJobStatus = (typeof MIGRATION_JOB_STATUSES)[number];

// ── Shared field rules ───────────────────────────────────────────────────────

export const SQL_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** A name that is used as-is in generated SQL. */
export function sqlIdentifier(label: string) {
  return z
    .string()
    .min(1, `${label} is required`)
    // PostgreSQL silently truncates identifiers past 63 bytes, and MySQL
    // rejects them past 64; 63 keeps generated SQL meaning what it says.
    .max(63, 'Max 63 characters')
    .regex(SQL_IDENTIFIER, 'Use letters, digits and underscores, and do not start with a digit');
}

/** Query string for list endpoints. Values arrive as strings and are coerced. */
export const paginationQuerySchema = z.object({
  offset: z.coerce.number<number>().int().min(0).default(0),
  limit: z.coerce.number<number>().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.input<typeof paginationQuerySchema>;
export type PaginationQueryDto = z.output<typeof paginationQuerySchema>;

/** Returned by DELETE endpoints that have nothing else to report. */
export interface DeletedResponse {
  id: string;
}

/** Returned by actions that succeed without data. */
export interface OkResponse {
  ok: true;
}

/** The highest maximum of children on a relationship. It means "any number". */
export const MANY_CHILDREN = 10_000;
