import { AUTH_STORAGE_KEY } from "@/lib/constants";
import { getGeneration } from "./generations.api";
import { getSchema } from "@/features/schemas";
import type { GenerationEvent } from "../types";
import {
  GENERATION_EVENTS,
  GENERATION_NAMESPACE,
  type GenerationClientEvents,
  type GenerationJob,
  type GenerationProgressPayload,
  type GenerationServerEvents,
  type GenerationStage,
} from "@relatrix/contracts";
import type { Socket } from "socket.io-client";

/**
 * Abstract transport for live generation events.
 *
 * Implementations:
 *   - mockGenerationTransport  (src/mocks/ws-transport) — timer-based simulator
 *   - realGenerationTransport  (below) — Socket.io connection to the NestJS backend
 *
 * Active transport is selected by providers.tsx based on NEXT_PUBLIC_ENABLE_MOCKS.
 */
export interface GenerationTransport {
  subscribe(jobId: string, onEvent: (event: GenerationEvent) => void): () => void;
}

let activeTransport: GenerationTransport | null = null;

export function setGenerationTransport(transport: GenerationTransport): void {
  activeTransport = transport;
}

export function getGenerationTransport(): GenerationTransport {
  if (!activeTransport) {
    throw new Error("Generation transport not initialized");
  }
  return activeTransport;
}

// Socket.io server origin — HTTP base URL, no /api suffix (HTTP prefix ≠ WS path)
export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:3001";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as { token?: string }).token ?? null : null;
  } catch {
    return null;
  }
}

// ── Real Socket.io transport ──────────────────────────────────────────────────

/** What the job set out to do: the socket's events don't repeat it. */
interface Plan {
  insertOrder: string[];
  perTable: Record<string, { tableName: string; total: number }>;
}

const NO_PLAN: Plan = { insertOrder: [], perTable: {} };

async function readPlan(job: GenerationJob): Promise<Plan> {
  // Without the schema its tables go by their IDs
  const schema = job.schemaId ? await getSchema(job.schemaId).catch(() => null) : null;
  const names = new Map(schema?.data.tables.map((t) => [t.id, t.name]));
  const insertOrder = job.estimate?.insertOrder ?? [];
  return {
    insertOrder,
    perTable: Object.fromEntries(insertOrder.map((id) => [id, { tableName: names.get(id) ?? id, total: job.estimate?.perTable[id] ?? 0 }])),
  };
}

const STAGES: Record<GenerationStage, string> = {
  generating: "the rows",
  formatting: "the file",
  seeding: "adding the rows to your database",
};

/**
 * Follows a job from two sides. HTTP says what the job set out to do, and how
 * it ended if it already has. The socket says how far it is: on subscribing,
 * the server first sends where the job is by then, so nothing is missed in
 * between. Its events wait for the HTTP answer, which they need to make sense.
 */
export const realGenerationTransport: GenerationTransport = {
  subscribe(jobId, onEvent) {
    let cleanup = () => {};
    // True once the job has ended: both sides may say so
    let terminal = false;
    // True once unsubscribe() runs. A fetch or socket event can come after
    // that (StrictMode runs effects twice), and nobody is listening then
    let cancelled = false;
    let plan = NO_PLAN;
    let started: number | null = null;
    /** Tables already reported as finished. */
    let finished = 0;

    const start = (totalRows: number, startedAt: string | null): void => {
      if (started !== null) return;
      started = startedAt ? Date.parse(startedAt) : Date.now();
      onEvent({ type: "job.started", jobId, totalRows, ...plan, startedAt: started });
    };

    /** The server counts rows over all tables, in the order of the plan. */
    const finishTables = (rows: number): void => {
      let sum = 0;
      plan.insertOrder.forEach((tableId, i) => {
        const { tableName, total } = plan.perTable[tableId];
        sum += total;
        if (i !== finished || sum > rows) return;
        finished++;
        onEvent({ type: "table.completed", jobId, tableId, tableName, rows: total, durationMs: 0 });
      });
    };

    const onProgress = (p: GenerationProgressPayload): void => {
      start(p.totalRowsEstimated, null);
      const elapsedMs = Math.max(0, Date.now() - started!);
      const rowsPerSecond = p.totalRowsGenerated / Math.max(elapsedMs / 1000, 0.1);
      const known = p.tableId ? plan.perTable[p.tableId] : undefined;
      onEvent({
        type: "progress",
        jobId,
        tableId: p.tableId ?? "unknown",
        tableName: p.tableName ?? STAGES[p.stage],
        rowsInTable: known?.total ?? p.totalRowsGenerated,
        totalInTable: known?.total ?? p.totalRowsEstimated,
        rowsOverall: p.totalRowsGenerated,
        totalOverall: p.totalRowsEstimated,
        rowsPerSecond,
        elapsedMs,
        estimatedRemainingMs: Math.max(0, Math.round(((p.totalRowsEstimated - p.totalRowsGenerated) / Math.max(rowsPerSecond, 1)) * 1000)),
      });
      finishTables(p.totalRowsGenerated);
    };

    const fromHttp = (job: GenerationJob): void => {
      if (job.status === "pending") return;
      start(job.rowsEstimated, job.startedAt);
      if (job.status === "running") {
        finishTables(job.rowsGenerated);
        return;
      }
      terminal = true;
      const at = job.completedAt ? Date.parse(job.completedAt) : Date.now();
      if (job.status === "completed") {
        onEvent({ type: "job.completed", jobId, totalRows: job.rowsGenerated, durationMs: at - started!, at, exportInfo: job.exportInfo ?? undefined });
      } else if (job.status === "failed") {
        onEvent({ type: "job.failed", jobId, error: job.errorInfo ?? { code: "GENERATION_ERROR", message: "Generation failed" }, at });
      } else {
        onEvent({ type: "job.cancelled", jobId, at });
      }
    };

    const ready = getGeneration(jobId)
      .then(async ({ data: job }) => {
        plan = await readPlan(job);
        if (!cancelled && !terminal) fromHttp(job);
      })
      // The socket's events alone still show progress
      .catch(() => {});

    /** Runs `handle` once the plan is there, unless it is no longer needed by then. */
    const whenReady = <T>(handle: (payload: T) => void) => (payload: T): void => {
      void ready.then(() => {
        if (!cancelled && !terminal) handle(payload);
      });
    };

    // Imported here so that it only loads when it is used
    void import("socket.io-client").then(({ io }) => {
      if (cancelled || terminal) return;
      const socket: Socket<GenerationServerEvents, GenerationClientEvents> = io(`${WS_URL}/${GENERATION_NAMESPACE}`, {
        auth: { token: getToken() },
        transports: ["websocket"],
        reconnectionAttempts: 5,
      });

      socket.on("connect", () => {
        socket.emit(GENERATION_EVENTS.subscribe, jobId);
      });
      socket.on(GENERATION_EVENTS.progress, whenReady(onProgress));
      socket.on(GENERATION_EVENTS.completed, whenReady((p) => {
        terminal = true;
        const at = Date.now();
        // The event carries no export details; the job does (download link,
        // file name, size). Fall back to the event alone if that read fails.
        void getGeneration(jobId)
          .then((res) => res.data.exportInfo ?? undefined)
          .catch(() => undefined)
          .then((exportInfo) => {
            if (!cancelled) onEvent({ type: "job.completed", jobId, totalRows: p.rowsGenerated, durationMs: at - (started ?? at), at, exportInfo });
          });
      }));
      socket.on(GENERATION_EVENTS.failed, whenReady((p) => {
        terminal = true;
        onEvent({ type: "job.failed", jobId, error: { code: "GENERATION_ERROR", message: p.error }, at: Date.now() });
      }));
      socket.on("connect_error", whenReady((err) => {
        onEvent({ type: "job.failed", jobId, error: { code: "WS_CONNECT_ERROR", message: err.message }, at: Date.now() });
      }));

      cleanup = () => {
        socket.emit(GENERATION_EVENTS.unsubscribe, jobId);
        socket.disconnect();
      };
    });

    return () => {
      cancelled = true;
      cleanup();
    };
  },
};
