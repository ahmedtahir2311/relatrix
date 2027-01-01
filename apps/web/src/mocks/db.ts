"use client";

import { DEMO_LOGIN, DEMO_STORAGE_KEY } from "@/lib/demo";
import { CONNECTIONS, RECENT_JOBS, SCHEMAS } from "./fixtures";
import type {
  AccessKey,
  AccessLogEntry,
  DbConnection,
  GenerationJob,
  Integrations,
  LabRun,
  MigrationJob,
  Recipe,
  Schema,
  SchemaVersion,
} from "@relatrix/contracts";

/** A kept version, with what the real API keeps to itself. */
export interface MockVersion extends SchemaVersion {
  schemaId: string;
  /** The database that matched the design then. */
  connectionId?: string;
  design: Schema;
}

export interface MockUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
}

/** Everything the demo knows. Plain JSON, and without passwords: see PASSWORDS. */
interface MockDb {
  schemas: Schema[];
  connections: DbConnection[];
  jobs: GenerationJob[];
  /** The design of each job as it was then, so that its file stays the same. */
  designs: Record<string, Pick<Schema, "tables" | "relationships">>;
  migrations: MigrationJob[];
  versions: MockVersion[];
  users: MockUser[];
  integrations: Integrations;
  accessKeys: AccessKey[];
  accessLog: AccessLogEntry[];
  /** Schemas whose sample proposal was accepted or refused. */
  answered: string[];
  labRuns: Array<LabRun & { until: number }>;
  recipes: Record<string, { recipe: Recipe; createdAt: string }>;
}

declare global {
  interface Window {
    __relatrixMockDb?: MockDb;
  }

}

/**
 * User ID → password, and connection ID → password. Only in memory: visitors
 * may type real ones, which don't belong in localStorage. After a reload any
 * password opens an account that was made in the demo.
 */
export const PASSWORDS = new Map<string, string>([["user_001", DEMO_LOGIN.password]]);

function fresh(): MockDb {
  return structuredClone<MockDb>({
    schemas: SCHEMAS,
    connections: CONNECTIONS,
    jobs: RECENT_JOBS,
    designs: {},
    migrations: [],
    versions: [],
    users: [{ id: "user_001", email: DEMO_LOGIN.email, name: "Demo User", avatarUrl: null, createdAt: "2026-01-15T10:00:00Z" }],
    integrations: { ai: null, sandbox: null, email: null, errors: null, server: { sandbox: true, email: false, errorTracking: false } },
    accessKeys: [],
    accessLog: [],
    answered: [],
    labRuns: [],
    recipes: {},
  });
}

function read(): Partial<MockDb> {
  try {
    return JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) ?? "{}") as Partial<MockDb>;
  } catch {
    return {};
  }
}

export function getMockDb(): MockDb {
  if (typeof window === "undefined") return fresh();
  window.__relatrixMockDb ??= { ...fresh(), ...read() };
  return window.__relatrixMockDb;
}

/** Keeps the changes for the next visit. */
export function saveMockDb(): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(getMockDb()));
  } catch {
    // Full or switched off: the demo still works until the page is reloaded
  }
}

/** The sample data as it was at first. */
export function resetMockDb(): void {
  window.__relatrixMockDb = fresh();
}

/** Another tab changed something: read it again on the next request. */
export function forgetMockDb(): void {
  delete window.__relatrixMockDb;
}
