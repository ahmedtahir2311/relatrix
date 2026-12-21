import type {
  ApiResponse,
  CreateMigrationJobRequest,
  MigrationJob,
  MigrationPreview,
  PaginatedResponse,
  PreviewMigrationRequest,
} from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export async function previewMigration(
  config: PreviewMigrationRequest,
): Promise<ApiResponse<MigrationPreview>> {
  const res = await apiClient.post("/migration/preview", config);
  return res.data;
}

export async function startMigration(
  config: CreateMigrationJobRequest,
): Promise<ApiResponse<MigrationJob>> {
  const res = await apiClient.post("/migration/jobs", config);
  return res.data;
}

export async function listMigrations(params?: {
  schemaId?: string;
}): Promise<PaginatedResponse<MigrationJob>> {
  const res = await apiClient.get("/migration/jobs", { params });
  return res.data;
}
