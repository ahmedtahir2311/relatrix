import type { ApiResponse } from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export interface ExportPreviewRow {
  [column: string]: string | number | boolean | null;
}

export async function getExportPreview(
  schemaId: string,
  tableId: string,
  limit = 10,
): Promise<ApiResponse<ExportPreviewRow[]>> {
  const res = await apiClient.get(`/schemas/${schemaId}/tables/${tableId}/preview`, {
    params: { limit },
  });
  return res.data;
}

export async function downloadExport(jobId: string): Promise<Blob> {
  const res = await apiClient.get(`/generation/jobs/${jobId}/export`, {
    responseType: "blob",
  });
  return res.data;
}
