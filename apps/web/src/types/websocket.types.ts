/**
 * WebSocket event protocol for live generation progress.
 * The server emits one of these events at most ~2 times/sec.
 * Frontend mock and future real backend must conform to this shape.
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
  exportInfo?: {
    format: string;
    downloadUrl?: string;
    fileName?: string;
    sizeBytes?: number;
  };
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
