import type {
  ApiResponse,
  CompareSchemaRequest,
  CreateMigrationJobRequest,
  MigrationJob,
  MigrationPreview,
  PaginatedResponse,
  PreviewMigrationRequest,
  SchemaComparison,
  UpdateDatabaseRequest,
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

/** What differs between a design and a database, or one of its kept versions. */
export async function compareSchema(request: CompareSchemaRequest): Promise<ApiResponse<SchemaComparison>> {
  const res = await apiClient.post("/migration/compare", request);
  return res.data;
}

export async function updateDatabase(request: UpdateDatabaseRequest): Promise<ApiResponse<MigrationJob>> {
  const res = await apiClient.post("/migration/update", request);
  return res.data;
}

export async function listMigrations(params?: {
  schemaId?: string;
}): Promise<PaginatedResponse<MigrationJob>> {
  const res = await apiClient.get("/migration/jobs", { params });
  return res.data;
}

/** The job's SQL file, fetched with the session token. */
export async function downloadMigrationSql(jobId: string): Promise<Blob> {
  const res = await apiClient.get(`/migration/jobs/${jobId}/download`, {
    responseType: "blob",
  });
  return res.data;
}
