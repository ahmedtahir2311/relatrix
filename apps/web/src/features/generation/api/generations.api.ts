import type {
  ApiResponse,
  DeletedResponse,
  GenerationEstimate,
  GenerationJob,
  GenerationReport,
  PaginatedResponse,
  StartGenerationRequest,
} from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";
import { LIST_LIMIT } from "@/lib/constants";

export async function listGenerations(params?: {
  schemaId?: string;
  limit?: number;
}): Promise<PaginatedResponse<GenerationJob>> {
  const res = await apiClient.get("/generation/jobs", { params: { limit: LIST_LIMIT, ...params } });
  return res.data;
}

export async function getGeneration(id: string): Promise<ApiResponse<GenerationJob>> {
  const res = await apiClient.get(`/generation/jobs/${id}`);
  return res.data;
}

export async function estimateGeneration(
  config: StartGenerationRequest,
): Promise<ApiResponse<GenerationEstimate>> {
  const res = await apiClient.post("/generation/estimate", config);
  return res.data;
}

export async function startGeneration(
  config: StartGenerationRequest,
): Promise<ApiResponse<GenerationJob>> {
  const res = await apiClient.post("/generation/start", config);
  return res.data;
}

export async function getReport(id: string): Promise<ApiResponse<GenerationReport>> {
  const res = await apiClient.get(`/generation/jobs/${id}/report`);
  return res.data;
}

export async function cancelGeneration(id: string): Promise<ApiResponse<{ id: string; status: string }>> {
  const res = await apiClient.delete(`/generation/jobs/${id}`);
  return res.data;
}

/** Takes a job out of the list, with its file. One that is running stops first. */
export async function deleteGeneration(id: string): Promise<ApiResponse<DeletedResponse>> {
  const res = await apiClient.delete(`/generation/jobs/${id}/record`);
  return res.data;
}

/** The generated file (SQL, CSV or JSON), downloaded with the user's token. */
export async function downloadExport(jobId: string): Promise<Blob> {
  const res = await apiClient.get(`/generation/jobs/${jobId}/export`, {
    responseType: "blob",
    // A large file on a slow connection takes longer than an ordinary answer may
    timeout: 0,
  });
  return res.data;
}
