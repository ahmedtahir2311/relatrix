import { AUTH_STORAGE_KEY } from "@/lib/constants";
import type { GenerationEvent } from "@/types/websocket.types";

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

// ── Backend event shapes (what the NestJS gateway actually emits) ─────────────

interface BackendProgressPayload {
  jobId: string;
  stage: "generating" | "formatting" | "seeding";
  tableId?: string;
  tableName?: string;
  totalRowsGenerated: number;
  totalRowsEstimated: number;
  percentComplete: number;
}

interface BackendCompletedPayload {
  jobId: string;
  rowsGenerated: number;
}

interface BackendFailedPayload {
  jobId: string;
  error: string;
}

// ── Real Socket.io transport ──────────────────────────────────────────────────

export const realGenerationTransport: GenerationTransport = {
  subscribe(jobId, onEvent) {
    // Lazily import socket.io-client so it only loads when mocks are disabled
    let cleanup = () => {};

    void import("socket.io-client").then(({ io }) => {
      // Connect to the /generation namespace on the backend
      const socket = io(`${WS_URL}/generation`, {
        auth: { token: getToken() },
        transports: ["websocket"],
        reconnectionAttempts: 5,
      });

      let started = false;

      socket.on("connect", () => {
        socket.emit("subscribe", jobId);
      });

      socket.on("progress", (p: BackendProgressPayload) => {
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

      socket.on("completed", (p: BackendCompletedPayload) => {
        onEvent({
          type: "job.completed",
          jobId: p.jobId,
          totalRows: p.rowsGenerated,
          durationMs: 0,
          at: Date.now(),
        });
      });

      socket.on("failed", (p: BackendFailedPayload) => {
        onEvent({
          type: "job.failed",
          jobId: p.jobId,
          error: { code: "GENERATION_ERROR", message: p.error },
          at: Date.now(),
        });
      });

      socket.on("connect_error", (err) => {
        onEvent({
          type: "job.failed",
          jobId,
          error: { code: "WS_CONNECT_ERROR", message: err.message },
          at: Date.now(),
        });
      });

      cleanup = () => {
        socket.emit("unsubscribe", jobId);
        socket.disconnect();
      };
    });

    // Return the cleanup function — it will be replaced once the import resolves
    return () => cleanup();
  },
};
