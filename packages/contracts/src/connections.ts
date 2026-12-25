import { z } from 'zod';
import { DB_DIALECTS, type ConnectionStatus, type DbDialect } from './common';

const portSchema = z.coerce
  .number<number>({ error: 'Port must be a number' })
  .int('Port must be a whole number')
  .min(1, 'Port must be between 1 and 65535')
  .max(65535, 'Port must be between 1 and 65535');

const connectionTargetFields = {
  dialect: z.enum(DB_DIALECTS).default('postgresql'),
  host: z.string().min(1, 'Host is required').max(253, 'Max 253 characters'),
  port: portSchema,
  database: z.string().min(1, 'Database name is required').max(100, 'Max 100 characters'),
  username: z.string().min(1, 'Username is required').max(100, 'Max 100 characters'),
  password: z.string().min(1, 'Password is required'),
  ssl: z.boolean().default(false),
  /** With `ssl`: take any certificate, also one no known authority signed. */
  sslAllowSelfSigned: z.boolean().default(false),
};

export const createConnectionSchema = z.object({
  name: z.string().min(1, 'Connection name is required').max(100, 'Max 100 characters'),
  ...connectionTargetFields,
  port: portSchema.default(5432),
});
export type CreateConnectionRequest = z.input<typeof createConnectionSchema>;
export type CreateConnectionDto = z.output<typeof createConnectionSchema>;

/** Test credentials without saving them. */
export const probeConnectionSchema = z.object(connectionTargetFields);
export type ProbeConnectionRequest = z.input<typeof probeConnectionSchema>;
export type ProbeConnectionDto = z.output<typeof probeConnectionSchema>;

/** The dialect of a saved connection cannot change. Omit password to keep the saved one. */
export const updateConnectionSchema = z.object({
  name: createConnectionSchema.shape.name.optional(),
  host: connectionTargetFields.host.optional(),
  port: portSchema.optional(),
  database: connectionTargetFields.database.optional(),
  username: connectionTargetFields.username.optional(),
  password: connectionTargetFields.password.optional(),
  ssl: z.boolean().optional(),
  sslAllowSelfSigned: z.boolean().optional(),
});
export type UpdateConnectionRequest = z.input<typeof updateConnectionSchema>;
export type UpdateConnectionDto = z.output<typeof updateConnectionSchema>;

export const executeQuerySchema = z.object({
  sql: z.string().min(1, 'SQL cannot be empty').max(100_000, 'Query too large'),
});
export type ExecuteQueryRequest = z.input<typeof executeQuerySchema>;
export type ExecuteQueryDto = z.output<typeof executeQuerySchema>;

// ── Responses ────────────────────────────────────────────────────────────────

/** A saved connection. The password is never included. */
export interface DbConnection {
  id: string;
  name: string;
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  ssl: boolean;
  sslAllowSelfSigned: boolean;
  status: ConnectionStatus;
  lastTestedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestConnectionResult {
  ok: boolean;
  latencyMs: number;
  serverVersion?: string;
  error?: string;
}

export interface QueryField {
  name: string;
}

export interface QueryResult {
  rows: Record<string, unknown>[];
  fields: QueryField[];
  rowCount: number;
  command: string;
  executionTimeMs: number;
}

/** GET /connections/:id/credentials */
export interface ConnectionCredentials {
  password: string;
}
