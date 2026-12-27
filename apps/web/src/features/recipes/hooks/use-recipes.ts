"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { copyRecipe, deleteRecipe, getRecipe, getRecipeFiles, shareRecipe } from "../api/recipes.api";
import type { RecipeFilesRequest, RecipeInput } from "@relatrix/contracts";

export function useSharedRecipe(token: string) {
  return useQuery({ queryKey: queryKeys.recipe(token), queryFn: () => getRecipe(token).then((r) => r.data) });
}

export function useShareRecipe() {
  return useMutation({ mutationFn: (recipe: RecipeInput) => shareRecipe(recipe).then((r) => r.data) });
}

export function useRecipeFiles() {
  return useMutation({ mutationFn: (request: RecipeFilesRequest) => getRecipeFiles(request).then((r) => r.data) });
}

export function useCopyRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => copyRecipe(token).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.schemas() }),
  });
}

export function useDeleteRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => deleteRecipe(token).then((r) => r.data),
    onSuccess: (_data, token) => qc.removeQueries({ queryKey: queryKeys.recipe(token) }),
  });
}
