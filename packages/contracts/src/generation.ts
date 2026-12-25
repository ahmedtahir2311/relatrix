import { z } from 'zod';
import {
  EXPORT_FORMATS,
  paginationQuerySchema,
  type ExportFormat,
  type GenerationJobStatus,
} from './common';

/** Most rows one table can get in a single job. */
export const MAX_ROWS_PER_TABLE = 10_000;

export const startGenerationSchema = z
  .object({
    schemaId: z.uuid('Invalid schema ID'),
    /** Table ID → row count. Tables not listed get batchSize rows. */
    tableRowCounts: z.record(z.uuid(), z.number().int().min(1).max(MAX_ROWS_PER_TABLE)).default({}),
    batchSize: z.number().int().min(1).max(10_000).default(10),
    exportFormat: z.enum(EXPORT_FORMATS).default('SQL'),
    connectionId: z.uuid().optional(),
    locale: z.string().default('en'),
    seed: z.number().int().optional(),
  })
  .refine((d) => d.exportFormat !== 'DIRECT_SEED' || !!d.connectionId, {
    error: 'connectionId is required when exportFormat is DIRECT_SEED',
    path: ['connectionId'],
  });
/** Body of POST /generation/estimate and POST /generation/start. */
export type StartGenerationRequest = z.input<typeof startGenerationSchema>;
export type StartGenerationDto = z.output<typeof startGenerationSchema>;

export const listGenerationJobsQuerySchema = paginationQuerySchema;

// ── Responses ────────────────────────────────────────────────────────────────

export interface GenerationEstimate {
  totalRows: number;
  /** Table ID → rows. */
  perTable: Record<string, number>;
  estimatedDurationMs: number;
  estimatedSizeBytes: number;
  /** Table IDs, parents before children. */
  insertOrder: string[];
}

/** The settings a job ran with, as stored. */
export interface GenerationJobConfig {
  schemaId: string;
  tableRowCounts: Record<string, number>;
  seed: number;
  batchSize: number;
  locale: string;
  exportFormat: ExportFormat;
  connectionId?: string;
}

/** Download the file with GET downloadUrl (authenticated). */
export interface GenerationExportInfo {
  format: ExportFormat;
  fileName: string;
  fileSizeBytes: number;
  downloadUrl: string;
  /** Only for DIRECT_SEED. */
  directSeed?: {
    connectionId: string;
    tablesSeeded: string[];
    rowsInserted: number;
  };
}

export interface GenerationErrorInfo {
  code: string;
  message: string;
  tableName?: string;
}

export interface GenerationJob {
  id: string;
  /** Null once the schema has been deleted; schemaName is kept. */
  schemaId: string | null;
  schemaName: string;
  status: GenerationJobStatus;
  config: GenerationJobConfig;
  estimate: GenerationEstimate | null;
  rowsGenerated: number;
  rowsEstimated: number;
  exportInfo: GenerationExportInfo | null;
  errorInfo: GenerationErrorInfo | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

/** DELETE /generation/jobs/:id */
export interface CancelGenerationResponse {
  id: string;
  status: GenerationJobStatus;
}
