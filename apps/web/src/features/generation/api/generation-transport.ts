import { AUTH_STORAGE_KEY } from "@/lib/constants";
import { getGeneration } from "./generations.api";
import { getSchema } from "@/features/schemas/api/schemas.api";
import type { GenerationEvent } from "../types/websocket.types";
import {
  GENERATION_EVENTS,
  GENERATION_NAMESPACE,
  type GenerationClientEvents,
  type GenerationJob,
  type GenerationServerEvents,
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

// ── REST reconciliation ─────────────────────────────────────────────────────
// A job can finish (even fail) before the socket finishes connecting and
// subscribing — the gateway only broadcasts progress/completed/failed at the
// moment they happen, with no replay for a late joiner. For a fast/trivial
// job this isn't a rare edge case: start → complete can take under 100ms,
// well inside typical WebSocket handshake + auth + room-join time. Fetch the
// job once via REST right away, in parallel with connecting the socket; if
// it's already in a terminal state, emit synthesized events from that so the
// UI doesn't sit on "connecting" forever. Callers are responsible for
// tracking whether they've already gone terminal (via their own `terminal`
// flag) so this never double-fires against a live WS event that got there
// first — see the `terminal` guard in subscribe() below.
function emitFromJob(
  job: GenerationJob,
  onEvent: (event: GenerationEvent) => void,
  tableNames: Record<string, string>,
): boolean {
  if (job.status !== "completed" && job.status !== "failed" && job.status !== "cancelled") {
    return false;
  }

  const insertOrder = job.estimate?.insertOrder ?? [];
  const perTable = job.estimate?.perTable ?? {};
  onEvent({
    type: "job.started",
    jobId: job.id,
    totalRows: job.rowsEstimated,
    insertOrder,
    perTable: Object.fromEntries(
      insertOrder.map((tid) => [tid, { tableName: tableNames[tid] ?? tid, total: perTable[tid] ?? 0 }]),
    ),
    startedAt: job.startedAt ? new Date(job.startedAt).getTime() : Date.now(),
  });

  if (job.status === "completed") {
    onEvent({
      type: "job.completed",
      jobId: job.id,
      totalRows: job.rowsGenerated,
      durationMs: 0,
      at: job.completedAt ? new Date(job.completedAt).getTime() : Date.now(),
      exportInfo: job.exportInfo ?? undefined,
    });
  } else if (job.status === "failed") {
    onEvent({
      type: "job.failed",
      jobId: job.id,
      error: job.errorInfo ?? { code: "GENERATION_ERROR", message: "Generation failed" },
      at: job.completedAt ? new Date(job.completedAt).getTime() : Date.now(),
    });
  } else {
    onEvent({ type: "job.cancelled", jobId: job.id, at: Date.now() });
  }
  return true;
}

// ── Real Socket.io transport ──────────────────────────────────────────────────

export const realGenerationTransport: GenerationTransport = {
  subscribe(jobId, onEvent) {
    // Lazily import socket.io-client so it only loads when mocks are disabled
    let cleanup = () => {};
    // True once the job has reached a terminal state — guards REST vs WS
    // from both emitting a completion.
    let terminal = false;
    // True once unsubscribe() runs. A fetch or socket event can resolve
    // after that (component unmounted, StrictMode's dev-only double-invoke
    // of effects, or a fast route change) and must not call onEvent into a
    // hook instance that's no longer listening — checked first, everywhere.
    let cancelled = false;
    let started = false;

    void getGeneration(jobId)
      .then(async (jobRes) => {
        if (cancelled || terminal) return;
        // Best-effort: real table names for the reconciled event below. If
        // this fails, emitFromJob falls back to raw table IDs.
        const { schemaId } = jobRes.data;
        const schemaRes = schemaId ? await getSchema(schemaId).catch(() => null) : null;
        if (cancelled || terminal) return;
        const tableNames = Object.fromEntries(
          (schemaRes?.data.tables ?? []).map((t) => [t.id, t.name]),
        );
        if (emitFromJob(jobRes.data, onEvent, tableNames)) terminal = true;
      })
      .catch(() => {});

    void import("socket.io-client").then(({ io }) => {
      if (cancelled || terminal) return;
      const socket: Socket<GenerationServerEvents, GenerationClientEvents> = io(
        `${WS_URL}/${GENERATION_NAMESPACE}`,
        {
          auth: { token: getToken() },
          transports: ["websocket"],
          reconnectionAttempts: 5,
        },
      );

      socket.on("connect", () => {
        socket.emit(GENERATION_EVENTS.subscribe, jobId);
      });

      socket.on(GENERATION_EVENTS.progress, (p) => {
        if (cancelled || terminal) return;
        // Emit a synthetic job.started on the first progress event so the store
        // transitions out of "connecting" state
        if (!started) {
          started = true;
          onEvent({
            type: "job.started",
            jobId: p.jobId,
            totalRows: p.totalRowsEstimated,
            insertOrder: p.tableId ? [p.tableId] : [],
            perTable: p.tableId
              ? { [p.tableId]: { tableName: p.tableName ?? p.tableId, total: 0 } }
              : {},
            startedAt: Date.now(),
          });
        }

        onEvent({
          type: "progress",
          jobId: p.jobId,
          tableId: p.tableId ?? "unknown",
          tableName: p.tableName ?? "Unknown",
          rowsInTable: p.totalRowsGenerated,
          totalInTable: p.totalRowsEstimated,
          rowsOverall: p.totalRowsGenerated,
          totalOverall: p.totalRowsEstimated,
          rowsPerSecond: 0,
          elapsedMs: 0,
          estimatedRemainingMs: 0,
        });
      });

      socket.on(GENERATION_EVENTS.completed, (p) => {
        if (cancelled || terminal) return;
        terminal = true;
        const at = Date.now();
        // The event carries no export details; the job does (download link,
        // file name, size). Fall back to the event alone if that read fails.
        void getGeneration(p.jobId)
          .then((res) => res.data.exportInfo ?? undefined)
          .catch(() => undefined)
          .then((exportInfo) => {
            if (cancelled) return;
            onEvent({
              type: "job.completed",
              jobId: p.jobId,
              totalRows: p.rowsGenerated,
              durationMs: 0,
              at,
              exportInfo,
            });
          });
      });

      socket.on(GENERATION_EVENTS.failed, (p) => {
        if (cancelled || terminal) return;
        terminal = true;
        onEvent({
          type: "job.failed",
          jobId: p.jobId,
          error: { code: "GENERATION_ERROR", message: p.error },
          at: Date.now(),
        });
      });

      socket.on("connect_error", (err) => {
        if (cancelled || terminal) return;
        onEvent({
          type: "job.failed",
          jobId,
          error: { code: "WS_CONNECT_ERROR", message: err.message },
          at: Date.now(),
        });
      });

      cleanup = () => {
        socket.emit(GENERATION_EVENTS.unsubscribe, jobId);
        socket.disconnect();
      };
    });

    // Returned to the caller as unsubscribe(). Marks this subscription
    // cancelled first (so any in-flight fetch or late socket event is a
    // no-op) and then tears down whatever's actually been set up so far.
    return () => {
      cancelled = true;
      cleanup();
    };
  },
};
