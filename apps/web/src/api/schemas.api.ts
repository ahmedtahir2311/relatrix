import { apiClient } from "./client";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  CreateColumnRequest,
  CreateRelationshipRequest,
  CreateSchemaRequest,
  CreateTableRequest,
  Schema,
  SchemaSummary,
  UpdateColumnRequest,
  UpdateSchemaRequest,
  UpdateTableRequest,
  ValidationResult,
} from "@/types/schema.types";

export async function listSchemas(params?: {
  offset?: number;
  limit?: number;
  search?: string;
}): Promise<PaginatedResponse<SchemaSummary>> {
  const res = await apiClient.get("/schemas", { params });
  return res.data;
}

export async function getSchema(id: string): Promise<ApiResponse<Schema>> {
  const res = await apiClient.get(`/schemas/${id}`);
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
  data: UpdateTableRequest,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.patch(`/schemas/${schemaId}/tables/${data.id}`, data);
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
  data: UpdateColumnRequest,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.patch(`/schemas/${schemaId}/columns/${data.id}`, data);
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
  data: Partial<CreateRelationshipRequest>,
): Promise<ApiResponse<Schema>> {
  const res = await apiClient.patch(`/schemas/${schemaId}/relationships/${relationshipId}`, data);
  return res.data;
}
