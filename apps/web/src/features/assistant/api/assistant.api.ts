import type { ApiResponse, DraftSchemaRequest, SchemaDraft, SchemaSuggestions, SuggestRequest } from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

/** An AI can take minutes to answer. The API gives up first, and says why. */
const PATIENT = { timeout: 200_000 };

export async function draftSchema(data: DraftSchemaRequest): Promise<ApiResponse<SchemaDraft>> {
  const res = await apiClient.post("/assistant/draft", data, PATIENT);
  return res.data;
}

export async function suggestChanges(data: SuggestRequest): Promise<ApiResponse<SchemaSuggestions>> {
  const res = await apiClient.post("/assistant/suggest", data, PATIENT);
  return res.data;
}
