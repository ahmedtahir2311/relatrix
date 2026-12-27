"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import {
  cancelGeneration,
  deleteGeneration,
  estimateGeneration,
  getGeneration,
  getReport,
  listGenerations,
  startGeneration,
} from "../api/generations.api";
import type { StartGenerationRequest } from "@relatrix/contracts";

export function useGenerationsList(schemaId?: string) {
  return useQuery({
    queryKey: [...queryKeys.generations(), { schemaId }],
    queryFn: () => listGenerations({ schemaId }).then((r) => r.data),
  });
}

export function useGeneration(id: string | undefined) {
  return useQuery({
    queryKey: id ? queryKeys.generation(id) : ["generations", "none"],
    queryFn: () => getGeneration(id as string).then((r) => r.data),
    enabled: Boolean(id),
  });
}

export function useGenerationReport(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.generation(id), "report"],
    queryFn: () => getReport(id).then((r) => r.data),
    enabled,
    // A finished job never changes
    staleTime: Infinity,
  });
}

export function useEstimateGeneration() {
  return useMutation({
    mutationFn: (cfg: StartGenerationRequest) => estimateGeneration(cfg).then((r) => r.data),
  });
}

export function useStartGeneration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cfg: StartGenerationRequest) => startGeneration(cfg).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.generations() }),
  });
}

export function useCancelGeneration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelGeneration(id).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.generations() }),
  });
}

export function useDeleteGeneration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteGeneration(id).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.generations() }),
  });
}
