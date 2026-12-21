import type { MigrationExportInfo, MigrationJob } from '@relatrix/contracts';
import type { MigrationJob as MigrationJobRow } from '../../database/schema';
import { toIso, toIsoOrNull } from '../../common/utils/dates';

/** A job row without the owner. The export may or may not carry its SQL. */
export type MigrationJobSummaryRow = Omit<MigrationJobRow, 'userId' | 'exportInfo'> & {
  exportInfo: MigrationExportInfo | null;
};

export function toMigrationJob(row: MigrationJobSummaryRow): MigrationJob {
  return {
    id: row.id,
    schemaId: row.schemaId,
    schemaName: row.schemaName,
    status: row.status,
    config: row.config,
    tablesApplied: row.tablesApplied,
    errorInfo: row.errorInfo,
    exportInfo: row.exportInfo && toMigrationExportInfo(row.exportInfo),
    createdAt: toIso(row.createdAt),
    completedAt: toIsoOrNull(row.completedAt),
  };
}

/** Lists the public fields, so the stored SQL never reaches a job response. */
function toMigrationExportInfo(info: MigrationExportInfo): MigrationExportInfo {
  return {
    downloadUrl: info.downloadUrl,
    fileName: info.fileName,
    fileSizeBytes: info.fileSizeBytes,
    dialect: info.dialect,
    tablesApplied: info.tablesApplied,
  };
}
