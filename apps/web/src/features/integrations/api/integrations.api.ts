import type { ApiResponse, DeletedIntegration, IntegrationKind, Integrations, ReportCrashRequest, SaveAiIntegrationRequest, SaveEmailIntegrationRequest, SaveErrorsIntegrationRequest, SaveSandboxIntegrationRequest } from "@relatrix/contracts";
import axios from "axios";
import { API_BASE_URL, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";

export async function getIntegrations(): Promise<ApiResponse<Integrations>> {
  return (await apiClient.get("/integrations")).data;
}

export async function saveAi(body: SaveAiIntegrationRequest): Promise<ApiResponse<Integrations>> {
  return (await apiClient.put("/integrations/ai", body)).data;
}

export async function saveSandbox(body: SaveSandboxIntegrationRequest): Promise<ApiResponse<Integrations>> {
  return (await apiClient.put("/integrations/sandbox", body)).data;
}

export async function saveEmail(body: SaveEmailIntegrationRequest): Promise<ApiResponse<Integrations>> {
  return (await apiClient.put("/integrations/email", body)).data;
}

export async function saveErrors(body: SaveErrorsIntegrationRequest): Promise<ApiResponse<Integrations>> {
  return (await apiClient.put("/integrations/errors", body)).data;
}

/** Not through apiClient, which shows failures: a report that fails must not add to the trouble. */
export async function reportCrash(body: ReportCrashRequest): Promise<void> {
  const { token } = useAuthStore.getState();
  await axios.post(`${API_BASE_URL}/integrations/errors/reports`, body, { headers: { Authorization: `Bearer ${token}` }, timeout: 10_000 }).catch(() => undefined);
}

export async function removeIntegration(kind: IntegrationKind): Promise<ApiResponse<DeletedIntegration>> {
  return (await apiClient.delete(`/integrations/${kind}`)).data;
}
