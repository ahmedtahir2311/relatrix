export type ExportFormat = "SQL" | "CSV" | "JSON" | "DIRECT_SEED";

export type JobStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface GenerationConfig {
  schemaId: string;
  tableRowCounts: Record<string, number>;
  seed: number;
  batchSize: number;
  locale: string;
  exportFormat: ExportFormat;
  connectionId?: string;
}

export interface GenerationEstimate {
  totalRows: number;
  perTable: Record<string, number>;
  estimatedDurationMs: number;
  estimatedSizeBytes: number;
  insertOrder: string[];
}

export interface GenerationJob {
  id: string;
  schemaId: string;
  schemaName: string;
  status: JobStatus;
  config: GenerationConfig;
  estimate?: GenerationEstimate;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  rowsGenerated: number;
  rowsEstimated: number;
  exportInfo?: ExportInfo;
  errorInfo?: ErrorInfo;
}

export interface ExportInfo {
  format: ExportFormat;
  downloadUrl?: string;
  fileName?: string;
  sizeBytes?: number;
  rowsSeeded?: number;
}

export interface ErrorInfo {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface TableStat {
  tableId: string;
  tableName: string;
  status: "pending" | "running" | "completed" | "failed";
  rowsGenerated: number;
  rowsEstimated: number;
  startedAt?: number;
  completedAt?: number;
}
