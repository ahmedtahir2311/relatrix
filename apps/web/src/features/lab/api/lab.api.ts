import type { ApiResponse, LabInfo, LabRun, ListLabRunsQuery, PaginatedResponse, StartLabRunRequest } from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export async function getLabInfo(): Promise<ApiResponse<LabInfo>> {
  const res = await apiClient.get("/lab");
  return res.data;
}

export async function listLabRuns(params: ListLabRunsQuery): Promise<PaginatedResponse<LabRun>> {
  const res = await apiClient.get("/lab/runs", { params });
  return res.data;
}

export async function getLabRun(id: string): Promise<ApiResponse<LabRun>> {
  const res = await apiClient.get(`/lab/runs/${id}`);
  return res.data;
}

export async function startLabRun(request: StartLabRunRequest): Promise<ApiResponse<LabRun>> {
  const res = await apiClient.post("/lab/runs", request);
  return res.data;
}

export async function stopLabRun(id: string): Promise<ApiResponse<LabRun>> {
  const res = await apiClient.post(`/lab/runs/${id}/stop`);
  return res.data;
}

export async function rewindLabRun(id: string): Promise<ApiResponse<LabRun>> {
  const res = await apiClient.post(`/lab/runs/${id}/rewind`);
  return res.data;
}
