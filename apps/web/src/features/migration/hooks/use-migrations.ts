"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { compareSchema, listMigrations, previewMigration, startMigration, updateDatabase } from "../api/migrations.api";
import type { CompareSchemaRequest, CreateMigrationJobRequest, PreviewMigrationRequest, UpdateDatabaseRequest } from "@relatrix/contracts";

export function useMigrationsList(schemaId?: string) {
  return useQuery({
    queryKey: [...queryKeys.migrations(), { schemaId }],
    queryFn: () => listMigrations({ schemaId }).then((r) => r.data),
  });
}

export function usePreviewMigration() {
  return useMutation({
    mutationFn: (cfg: PreviewMigrationRequest) => previewMigration(cfg).then((r) => r.data),
  });
}

export function useStartMigration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cfg: CreateMigrationJobRequest) => startMigration(cfg).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.migrations() }),
  });
}

export function useCompareSchema() {
  return useMutation({
    mutationFn: (request: CompareSchemaRequest) => compareSchema(request).then((r) => r.data),
  });
}

export function useUpdateDatabase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (request: UpdateDatabaseRequest) => updateDatabase(request).then((r) => r.data),
    // A failed update is in the history too
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.migrations() }),
  });
}
