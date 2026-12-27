import type { ApiResponse, Proposal } from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export async function listProposals(schemaId: string): Promise<ApiResponse<Proposal[]>> {
  return (await apiClient.get(`/schemas/${schemaId}/proposals`)).data;
}

export async function decideProposal(id: string, accept: boolean): Promise<ApiResponse<Proposal>> {
  return (await apiClient.post(`/proposals/${id}/decision`, { accept })).data;
}
