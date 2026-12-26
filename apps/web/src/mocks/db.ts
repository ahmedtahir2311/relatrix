"use client";

/**
 * Tiny in-memory mock store. Survives across MSW handler calls as long as the
 * page isn't reloaded. Replaces the future real backend with the same shapes.
 */

import { CONNECTIONS, RECENT_JOBS, SCHEMAS } from "./fixtures";
import type {
  DbConnection,
  GenerationJob,
  MigrationJob,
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

interface MockDb {
  schemas: Schema[];
  connections: DbConnection[];
  jobs: GenerationJob[];
  migrations: MigrationJob[];
  versions: MockVersion[];
}

declare global {
  interface Window {
    __relatrixMockDb?: MockDb;
  }

}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getMockDb(): MockDb {
  if (typeof window === "undefined") {
    return { schemas: clone(SCHEMAS), connections: clone(CONNECTIONS), jobs: clone(RECENT_JOBS), migrations: [], versions: [] };
  }
  if (!window.__relatrixMockDb) {
    window.__relatrixMockDb = {
      schemas: clone(SCHEMAS),
      connections: clone(CONNECTIONS),
      jobs: clone(RECENT_JOBS),
      migrations: [],
      versions: [],
    };
  }
  return window.__relatrixMockDb;
}

export function resetMockDb(): void {
  if (typeof window === "undefined") return;
  window.__relatrixMockDb = {
    schemas: clone(SCHEMAS),
    connections: clone(CONNECTIONS),
    jobs: clone(RECENT_JOBS),
    migrations: [],
      versions: [],
  };
}
