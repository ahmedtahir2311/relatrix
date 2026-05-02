"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listMigrations, previewMigration, startMigration } from "@/api/migrations.api";
import type { MigrationConfig } from "@/types/migration.types";

const migrationKeys = {
  all: () => ["migrations"] as const,
  list: (schemaId?: string) => ["migrations", { schemaId }] as const,
};

export function useMigrationsList(schemaId?: string) {
  return useQuery({
    queryKey: migrationKeys.list(schemaId),
    queryFn: () => listMigrations({ schemaId }).then((r) => r.data),
  });
}

export function usePreviewMigration() {
  return useMutation({
    mutationFn: (cfg: MigrationConfig) => previewMigration(cfg).then((r) => r.data),
  });
}

export function useStartMigration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cfg: MigrationConfig) => startMigration(cfg).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: migrationKeys.all() }),
  });
}
