import type { GenerationExportInfo } from "@relatrix/contracts";

/**
 * The events the live generation view consumes. This is the app's own model:
 * api/ws.ts builds it from the server's Socket.IO events (their shapes are in
 * @relatrix/contracts), and mocks/ws-transport.ts simulates it.
 */

export type GenerationEvent =
  | JobStartedEvent
  | TableStartedEvent
  | ProgressEvent
  | TableCompleteEvent
  | CompletedEvent
  | FailedEvent
  | CancelledEvent;

export interface JobStartedEvent {
  type: "job.started";
  jobId: string;
  totalRows: number;
  insertOrder: string[];
  perTable: Record<string, { tableName: string; total: number }>;
  startedAt: number;
}

export interface TableStartedEvent {
  type: "table.started";
  jobId: string;
  tableId: string;
  tableName: string;
  total: number;
  at: number;
}

export interface ProgressEvent {
  type: "progress";
  jobId: string;
  tableId: string;
  tableName: string;
  rowsInTable: number;
  totalInTable: number;
  rowsOverall: number;
  totalOverall: number;
  rowsPerSecond: number;
  elapsedMs: number;
  estimatedRemainingMs: number;
}

export interface TableCompleteEvent {
  type: "table.completed";
  jobId: string;
  tableId: string;
  tableName: string;
  rows: number;
  durationMs: number;
}

export interface CompletedEvent {
  type: "job.completed";
  jobId: string;
  totalRows: number;
  durationMs: number;
  exportInfo?: GenerationExportInfo;
  at: number;
}

export interface FailedEvent {
  type: "job.failed";
  jobId: string;
  error: { code: string; message: string };
  at: number;
}

export interface CancelledEvent {
  type: "job.cancelled";
  jobId: string;
  at: number;
}

/** Progress of one table in the live generation view. */
export interface TableStat {
  tableId: string;
  tableName: string;
  status: "pending" | "running" | "completed" | "failed";
  rowsGenerated: number;
  rowsEstimated: number;
  startedAt?: number;
  completedAt?: number;
}
