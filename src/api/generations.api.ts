import { apiClient } from "./client";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  GenerationConfig,
  GenerationEstimate,
  GenerationJob,
} from "@/types/generation.types";

export async function listGenerations(params?: {
  schemaId?: string;
  limit?: number;
}): Promise<PaginatedResponse<GenerationJob>> {
  const res = await apiClient.get("/generation/jobs", { params });
  return res.data;
}

export async function getGeneration(id: string): Promise<ApiResponse<GenerationJob>> {
  const res = await apiClient.get(`/generation/jobs/${id}`);
  return res.data;
}

export async function estimateGeneration(
  config: GenerationConfig,
): Promise<ApiResponse<GenerationEstimate>> {
  const res = await apiClient.post("/generation/estimate", config);
  return res.data;
}

export async function startGeneration(
  config: GenerationConfig,
): Promise<ApiResponse<GenerationJob>> {
  const res = await apiClient.post("/generation/start", config);
  return res.data;
}

export async function cancelGeneration(id: string): Promise<ApiResponse<{ id: string; status: string }>> {
  const res = await apiClient.delete(`/generation/jobs/${id}`);
  return res.data;
}

export async function downloadGeneration(id: string): Promise<Blob> {
  const res = await apiClient.get(`/generation/jobs/${id}/export`, { responseType: "blob" });
  return res.data as Blob;
}
