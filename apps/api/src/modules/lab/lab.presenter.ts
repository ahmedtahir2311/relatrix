import type { LabRun } from '@relatrix/contracts';
import type { LabRun as LabRunRow } from '../../database/schema';
import { toIso, toIsoOrNull } from '../../common/utils/dates';

/** A run without its owner and the script of a live one. */
export function toLabRun(row: LabRunRow): LabRun {
  return {
    id: row.id,
    kind: row.kind,
    schemaId: row.schemaId,
    schemaName: row.schemaName,
    status: row.status,
    config: row.config,
    progress: row.progress,
    report: row.report,
    error: row.error,
    createdAt: toIso(row.createdAt),
    finishedAt: toIsoOrNull(row.finishedAt),
  };
}
