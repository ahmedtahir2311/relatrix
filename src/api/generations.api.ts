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
  const res = await apiClient.get("/generations", { params });
  return res.data;
}

export async function getGeneration(id: string): Promise<ApiResponse<GenerationJob>> {
  const res = await apiClient.get(`/generations/${id}`);
  return res.data;
}

export async function estimateGeneration(
  config: GenerationConfig,
): Promise<ApiResponse<GenerationEstimate>> {
  const res = await apiClient.post("/generations/estimate", config);
  return res.data;
}

export async function startGeneration(
  config: GenerationConfig,
): Promise<ApiResponse<GenerationJob>> {
  const res = await apiClient.post("/generations", config);
  return res.data;
}

export async function cancelGeneration(id: string): Promise<ApiResponse<GenerationJob>> {
  const res = await apiClient.post(`/generations/${id}/cancel`);
  return res.data;
}
