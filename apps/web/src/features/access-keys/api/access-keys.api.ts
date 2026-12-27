import type { AccessKey, AccessLogEntry, ApiResponse, CreateAccessKeyRequest, CreatedAccessKey, DeletedResponse, PaginatedResponse } from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export const LOG_PAGE_SIZE = 20;

export async function listAccessKeys(): Promise<ApiResponse<AccessKey[]>> {
  return (await apiClient.get("/access-keys")).data;
}

export async function createAccessKey(body: CreateAccessKeyRequest): Promise<ApiResponse<CreatedAccessKey>> {
  return (await apiClient.post("/access-keys", body)).data;
}

export async function deleteAccessKey(id: string): Promise<ApiResponse<DeletedResponse>> {
  return (await apiClient.delete(`/access-keys/${id}`)).data;
}

export async function getAccessLog(page: number): Promise<PaginatedResponse<AccessLogEntry>> {
  return (await apiClient.get("/access-keys/log", { params: { offset: page * LOG_PAGE_SIZE, limit: LOG_PAGE_SIZE } })).data;
}
