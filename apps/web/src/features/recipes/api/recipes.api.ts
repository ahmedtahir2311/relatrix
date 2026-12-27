import type { ApiResponse, CopiedRecipe, RecipeFile, RecipeFilesRequest, RecipeInput, SharedRecipe } from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export async function shareRecipe(recipe: RecipeInput): Promise<ApiResponse<SharedRecipe>> {
  const res = await apiClient.post("/recipes", { recipe });
  return res.data;
}

export async function getRecipe(token: string): Promise<ApiResponse<SharedRecipe>> {
  const res = await apiClient.get(`/recipes/${encodeURIComponent(token)}`);
  return res.data;
}

export async function copyRecipe(token: string): Promise<ApiResponse<CopiedRecipe>> {
  const res = await apiClient.post(`/recipes/${encodeURIComponent(token)}/copy`);
  return res.data;
}

export async function deleteRecipe(token: string): Promise<ApiResponse<{ id: string }>> {
  const res = await apiClient.delete(`/recipes/${encodeURIComponent(token)}`);
  return res.data;
}

export async function getRecipeFiles(request: RecipeFilesRequest): Promise<ApiResponse<RecipeFile[]>> {
  const res = await apiClient.post("/recipes/files", request);
  return res.data;
}
