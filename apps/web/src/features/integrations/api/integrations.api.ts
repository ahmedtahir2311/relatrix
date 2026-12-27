import type { ApiResponse, DeletedIntegration, IntegrationKind, Integrations, SaveAiIntegrationRequest, SaveSandboxIntegrationRequest } from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export async function getIntegrations(): Promise<ApiResponse<Integrations>> {
  return (await apiClient.get("/integrations")).data;
}

export async function saveAi(body: SaveAiIntegrationRequest): Promise<ApiResponse<Integrations>> {
  return (await apiClient.put("/integrations/ai", body)).data;
}

export async function saveSandbox(body: SaveSandboxIntegrationRequest): Promise<ApiResponse<Integrations>> {
  return (await apiClient.put("/integrations/sandbox", body)).data;
}

export async function removeIntegration(kind: IntegrationKind): Promise<ApiResponse<DeletedIntegration>> {
  return (await apiClient.delete(`/integrations/${kind}`)).data;
}
