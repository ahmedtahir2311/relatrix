"use client";

/**
 * Tiny in-memory mock store. Survives across MSW handler calls as long as the
 * page isn't reloaded. Replaces the future real backend with the same shapes.
 */

import type { Schema } from "@/types/schema.types";
import type { DbConnection } from "@/types/connection.types";
import type { GenerationJob } from "@/types/generation.types";
import type { MigrationJob } from "@/types/migration.types";
import { CONNECTIONS, RECENT_JOBS, SCHEMAS } from "./fixtures";

interface MockDb {
  schemas: Schema[];
  connections: DbConnection[];
  jobs: GenerationJob[];
  migrations: MigrationJob[];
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
    return { schemas: clone(SCHEMAS), connections: clone(CONNECTIONS), jobs: clone(RECENT_JOBS), migrations: [] };
  }
  if (!window.__relatrixMockDb) {
    window.__relatrixMockDb = {
      schemas: clone(SCHEMAS),
      connections: clone(CONNECTIONS),
      jobs: clone(RECENT_JOBS),
      migrations: [],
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
  };
}
