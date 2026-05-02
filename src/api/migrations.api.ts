import { apiClient } from "./client";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type { MigrationConfig, MigrationJob, MigrationPreview } from "@/types/migration.types";

export async function previewMigration(
  config: MigrationConfig,
): Promise<ApiResponse<MigrationPreview>> {
  const res = await apiClient.post("/migrations/preview", config);
  return res.data;
}

export async function startMigration(
  config: MigrationConfig,
): Promise<ApiResponse<MigrationJob>> {
  const res = await apiClient.post("/migrations", config);
  return res.data;
}

export async function listMigrations(params?: {
  schemaId?: string;
}): Promise<PaginatedResponse<MigrationJob>> {
  const res = await apiClient.get("/migrations", { params });
  return res.data;
}
