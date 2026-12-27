import { z } from 'zod';

/** Starts every key, so that one that leaks is easy to recognise. */
export const ACCESS_KEY_PREFIX = 'rlx_';
export const MAX_ACCESS_KEYS = 20;
/** Days a key can work for. */
export const ACCESS_KEY_DAYS = [30, 90, 365] as const;

/** Body of POST /access-keys. A key can only read unless it says otherwise. */
export const createAccessKeySchema = z
  .object({
    name: z.string().trim().min(1, 'Give it a name, like the assistant that uses it').max(60, 'Max 60 characters'),
    /** Null: every schema, later ones included. */
    schemaIds: z.array(z.uuid()).min(1, 'Choose at least one schema').max(100, 'Max 100 schemas').nullable(),
    canPropose: z.boolean().default(false),
    canGenerate: z.boolean().default(false),
    /** The databases it may add generated rows to. */
    connectionIds: z.array(z.uuid()).max(20, 'Max 20 connections').default([]),
    /** Null: until it is deleted. */
    expiresInDays: z.union(ACCESS_KEY_DAYS.map((d) => z.literal(d))).nullable().default(90),
  })
  .refine((k) => k.connectionIds.length === 0 || k.canGenerate, { error: 'Only a key that can generate data can fill a database', path: ['connectionIds'] });
export type CreateAccessKeyRequest = z.input<typeof createAccessKeySchema>;
export type CreateAccessKeyDto = z.output<typeof createAccessKeySchema>;

// ── Responses ────────────────────────────────────────────────────────────────

/** `ended`: the account's password changed after it was made. */
export type AccessKeyStatus = 'active' | 'expired' | 'ended';

/** The key itself is shown once, when it is made. */
export interface AccessKey {
  id: string;
  name: string;
  /** The last four characters, to tell keys apart. */
  keyEnd: string;
  status: AccessKeyStatus;
  schemas: Array<{ id: string; name: string }> | null;
  canPropose: boolean;
  canGenerate: boolean;
  connections: Array<{ id: string; name: string }>;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
}

/** POST /access-keys */
export interface CreatedAccessKey extends AccessKey {
  key: string;
}

/** One thing an assistant did, or tried. GET /access-keys/log, newest first. */
export interface AccessLogEntry {
  id: string;
  /** Kept when the key is deleted. */
  keyName: string;
  tool: string;
  detail: string;
  ok: boolean;
  createdAt: string;
}
