import type { GenerationJob, GenerationLocale, StartGenerationRequest } from "@relatrix/contracts";

/**
 * The same settings again, for new rows: another seed, and dates up to today.
 * Null when the schema is gone, since the rows are made from it.
 */
export function regenerateRequest({ schemaId, config }: GenerationJob): StartGenerationRequest | null {
  if (!schemaId) return null;
  return {
    schemaId,
    tableRowCounts: config.tableRowCounts,
    batchSize: config.batchSize,
    locale: config.locale as GenerationLocale,
    // Jobs from before these could be chosen
    realistic: config.realistic ?? false,
    difficult: config.difficult ?? 0,
    facts: config.facts ?? [],
    exportFormat: config.exportFormat,
    dialect: config.dialect,
    connectionId: config.connectionId,
  };
}
