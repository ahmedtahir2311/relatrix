"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { listMigrations, previewMigration, startMigration } from "../api/migrations.api";
import type { CreateMigrationJobRequest, PreviewMigrationRequest } from "@relatrix/contracts";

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
