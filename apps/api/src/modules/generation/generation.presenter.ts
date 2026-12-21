import type { GenerationExportInfo, GenerationJob } from '@relatrix/contracts';
import type { GenerationJob as GenerationJobRow } from '../../database/schema';
import { toIso, toIsoOrNull } from '../../common/utils/dates';

/** A job row without the owner, and with the export's file content left out. */
export type GenerationJobSummaryRow = Omit<GenerationJobRow, 'userId' | 'exportInfo'> & {
  exportInfo: GenerationExportInfo | null;
};

export function toGenerationJob(row: GenerationJobSummaryRow): GenerationJob {
  return {
    id: row.id,
    schemaId: row.schemaId,
    schemaName: row.schemaName,
    status: row.status,
    config: row.config,
    estimate: row.estimate,
    rowsGenerated: row.rowsGenerated,
    rowsEstimated: row.rowsEstimated,
    exportInfo: row.exportInfo && toGenerationExportInfo(row.exportInfo),
    errorInfo: row.errorInfo,
    createdAt: toIso(row.createdAt),
    startedAt: toIsoOrNull(row.startedAt),
    completedAt: toIsoOrNull(row.completedAt),
  };
}

/** Lists the public fields, so stored file content never reaches a response. */
function toGenerationExportInfo(info: GenerationExportInfo): GenerationExportInfo {
  return {
    format: info.format,
    fileName: info.fileName,
    fileSizeBytes: info.fileSizeBytes,
    downloadUrl: info.downloadUrl,
    ...(info.directSeed && { directSeed: info.directSeed }),
  };
}
