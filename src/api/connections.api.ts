import { apiClient } from "./client";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  CreateConnectionRequest,
  DbConnection,
  TestConnectionResult,
  UpdateConnectionRequest,
} from "@/types/connection.types";

export async function listConnections(): Promise<PaginatedResponse<DbConnection>> {
  const res = await apiClient.get("/connections");
  return res.data;
}

export async function createConnection(
  data: CreateConnectionRequest,
): Promise<ApiResponse<DbConnection>> {
  const res = await apiClient.post("/connections", data);
  return res.data;
}

export async function updateConnection(
  data: UpdateConnectionRequest,
): Promise<ApiResponse<DbConnection>> {
  const res = await apiClient.patch(`/connections/${data.id}`, data);
  return res.data;
}

export async function deleteConnection(id: string): Promise<ApiResponse<{ id: string }>> {
  const res = await apiClient.delete(`/connections/${id}`);
  return res.data;
}

export async function testConnection(id: string): Promise<ApiResponse<TestConnectionResult>> {
  const res = await apiClient.post(`/connections/${id}/test`);
  return res.data;
}

export async function probeConnection(
  data: Omit<CreateConnectionRequest, 'name'>,
): Promise<ApiResponse<TestConnectionResult>> {
  const res = await apiClient.post('/connections/probe', data);
  return res.data;
}

export async function revealCredentials(id: string): Promise<ApiResponse<{ password: string }>> {
  const res = await apiClient.get(`/connections/${id}/credentials`);
  return res.data;
}

export interface QueryResult {
  rows: Record<string, unknown>[];
  fields: { name: string }[];
  rowCount: number;
  command: string;
  executionTimeMs: number;
}

export async function executeQuery(
  id: string,
  sql: string,
): Promise<ApiResponse<QueryResult>> {
  const res = await apiClient.post(`/connections/${id}/execute`, { sql });
  return res.data;
}
