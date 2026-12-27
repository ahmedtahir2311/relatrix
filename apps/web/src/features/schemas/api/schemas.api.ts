import type {
  ApiResponse,
  CreateColumnRequest,
  CreateRelationshipRequest,
  CreateSchemaRequest,
  CreateTableRequest,
  ImportSchemaRequest,
  ImportSchemaResult,
  PaginatedResponse,
  RecipeFile,
  SaveVersionRequest,
  Schema,
  SchemaCodeRequest,
  SchemaSummary,
  SchemaVersion,
  UpdateColumnRequest,
  UpdateSchemaRequest,
  UpdateRelationshipRequest,
  UpdateTableRequest,
  ValidationResult,
} from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";
import { LIST_LIMIT } from "@/lib/constants";

export async function listSchemas(params?: {
  offset?: number;
  limit?: number;
  search?: string;
}): Promise<PaginatedResponse<SchemaSummary>> {
  const res = await apiClient.get("/schemas", { params: { limit: LIST_LIMIT, ...params } });
  return res.data;
}

export async function getSchema(id: string): Promise<ApiResponse<Schema>> {
  const res = await apiClient.get(`/schemas/${id}`);
  return res.data;
}

export async function getSchemaCode(id: string, params: SchemaCodeRequest): Promise<ApiResponse<RecipeFile[]>> {
  const res = await apiClient.get(`/schemas/${id}/code`, { params });
  return res.data;
}

export async function createSchema(data: CreateSchemaRequest): Promise<ApiResponse<Schema>> {
  const res = await apiClient.post("/schemas", data);
  return res.data;
}

export async function updateSchema(id: string, data: UpdateSchemaRequest): Promise<ApiResponse<Schema>> {
  const res = await apiClient.patch(`/schemas/${id}`, data);
  return res.data;
}

export async function replaceSchema(id: string, data: Schema): Promise<ApiResponse<Schema>> {
  const res = await apiClient.put(`/schemas/${id}`, data);
  return res.data;
}

export async function deleteSchema(id: string): Promise<ApiResponse<{ id: string }>> {
  const res = await apiClient.delete(`/schemas/${id}`);
  return res.data;
}

export async function validateSchema(id: string): Promise<ApiResponse<ValidationResult>> {
  const res = await apiClient.post(`/schemas/${id}/validate`);
  return res.data;
}

export async function createTable(
  schemaId: string,
  data: CreateTableRequest,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.post(`/schemas/${schemaId}/tables`, data);
  return res.data;
}

export async function updateTable(
  schemaId: string,
  { id, ...patch }: UpdateTableRequest & { id: string },
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.patch(`/schemas/${schemaId}/tables/${id}`, patch);
  return res.data;
}

export async function deleteTable(schemaId: string, tableId: string): Promise<ApiResponse<Schema>> {
  const res = await apiClient.delete(`/schemas/${schemaId}/tables/${tableId}`);
  return res.data;
}

export async function createColumn(
  schemaId: string,
  data: CreateColumnRequest,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.post(`/schemas/${schemaId}/columns`, data);
  return res.data;
}

export async function updateColumn(
  schemaId: string,
  { id, ...patch }: UpdateColumnRequest & { id: string },
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.patch(`/schemas/${schemaId}/columns/${id}`, patch);
  return res.data;
}

export async function deleteColumn(schemaId: string, columnId: string): Promise<ApiResponse<Schema>> {
  const res = await apiClient.delete(`/schemas/${schemaId}/columns/${columnId}`);
  return res.data;
}

export async function createRelationship(
  schemaId: string,
  data: CreateRelationshipRequest,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.post(`/schemas/${schemaId}/relationships`, data);
  return res.data;
}

export async function deleteRelationship(
  schemaId: string,
  relationshipId: string,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.delete(`/schemas/${schemaId}/relationships/${relationshipId}`);
  return res.data;
}

export async function updateRelationship(
  schemaId: string,
  relationshipId: string,
  data: UpdateRelationshipRequest,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.patch(`/schemas/${schemaId}/relationships/${relationshipId}`, data);
  return res.data;
}

export async function importSchema(data: ImportSchemaRequest): Promise<ApiResponse<ImportSchemaResult>> {
  const res = await apiClient.post("/schemas/import", data);
  return res.data;
}

export async function listVersions(schemaId: string): Promise<ApiResponse<SchemaVersion[]>> {
  const res = await apiClient.get(`/schemas/${schemaId}/versions`);
  return res.data;
}

export async function saveVersion(schemaId: string, data: SaveVersionRequest): Promise<ApiResponse<SchemaVersion>> {
  const res = await apiClient.post(`/schemas/${schemaId}/versions`, data);
  return res.data;
}

export async function restoreVersion(schemaId: string, versionId: string): Promise<ApiResponse<Schema>> {
  const res = await apiClient.post(`/schemas/${schemaId}/versions/${versionId}/restore`);
  return res.data;
}
