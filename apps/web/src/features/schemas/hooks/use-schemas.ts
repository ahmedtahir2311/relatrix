"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import {
  createColumn,
  createRelationship,
  createSchema,
  createTable,
  deleteColumn,
  deleteRelationship,
  deleteSchema,
  deleteTable,
  getSchema,
  getSchemaCode,
  importSchema,
  listSchemas,
  listVersions,
  replaceSchema,
  restoreVersion,
  saveVersion,
  updateColumn,
  updateRelationship,
  updateSchema,
  updateTable,
  validateSchema,
} from "../api/schemas.api";
import { useSchemaEditorStore } from "../stores/schema.store";
import type {
  CreateColumnRequest,
  CreateRelationshipRequest,
  CreateSchemaRequest,
  CreateTableRequest,
  ImportSchemaRequest,
  SaveVersionRequest,
  Schema,
  SchemaCodeRequest,
  UpdateColumnRequest,
  UpdateSchemaRequest,
  UpdateTableRequest,
} from "@relatrix/contracts";

export function useSchemasList(search?: string) {
  return useQuery({
    queryKey: [...queryKeys.schemas(), { search }],
    queryFn: () => listSchemas({ search }).then((r) => r.data),
    // Keep the last results on screen while a new search loads
    placeholderData: search === undefined ? undefined : keepPreviousData,
  });
}

export function useSchema(id: string | undefined) {
  return useQuery({
    queryKey: id ? queryKeys.schema(id) : ["schemas", "none"],
    queryFn: () => getSchema(id as string).then((r) => r.data),
    enabled: Boolean(id),
  });
}

export function useSchemaCode(id: string | undefined, params: Required<SchemaCodeRequest>) {
  return useQuery({
    queryKey: queryKeys.schemaCode(id ?? "none", params.format, params.dialect),
    queryFn: () => getSchemaCode(id as string, params).then((r) => r.data),
    enabled: Boolean(id),
    // The design may have changed by the next time
    gcTime: 0,
    staleTime: 0,
  });
}

export function useCreateSchema() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateSchemaRequest) => createSchema(data).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.schemas() });
    },
  });
}

export function useImportSchema() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: ImportSchemaRequest) => importSchema(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.schemas() }),
  });
}

/** Asked again each time the list opens: updating a database adds to it too. */
export function useSchemaVersions(schemaId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.schemaVersions(schemaId),
    queryFn: () => listVersions(schemaId).then((r) => r.data),
    enabled,
    staleTime: 0,
  });
}

export function useSaveVersion(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: SaveVersionRequest) => saveVersion(schemaId, data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.schemaVersions(schemaId) }),
  });
}

export function useRestoreVersion(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => restoreVersion(schemaId, versionId).then((r) => r.data),
    onSuccess: (data) => {
      // Positions staged by dragging would hide the restored ones
      useSchemaEditorStore.getState().clearPendingPositions();
      qc.setQueryData(queryKeys.schema(schemaId), data);
      qc.invalidateQueries({ queryKey: queryKeys.schemas() });
      qc.invalidateQueries({ queryKey: queryKeys.schemaVersions(schemaId) });
    },
  });
}

export function useUpdateSchema(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateSchemaRequest) => updateSchema(id, data).then((r) => r.data),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys.schema(id), data);
      qc.invalidateQueries({ queryKey: queryKeys.schemas() });
    },
  });
}

export function useReplaceSchema(id: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t update the schema" },
    mutationFn: (data: Schema) => replaceSchema(id, data).then((r) => r.data),
    onSuccess: (data) => {
      // Positions staged by dragging would hide the ones that just arrived
      // (auto-arrange, undo, restore)
      useSchemaEditorStore.getState().clearPendingPositions();
      qc.setQueryData(queryKeys.schema(id), data);
      qc.invalidateQueries({ queryKey: queryKeys.schemas() });
    },
  });
}

export function useDeleteSchema() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSchema(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.schemas() }),
  });
}

export function useValidateSchema(id: string) {
  return useMutation({
    mutationFn: () => validateSchema(id).then((r) => r.data),
  });
}

function applyOptimistic(
  qc: ReturnType<typeof useQueryClient>,
  id: string,
  updater: (s: Schema) => Schema,
): { previous: Schema | undefined } {
  const previous = qc.getQueryData<Schema>(queryKeys.schema(id));
  if (previous) qc.setQueryData<Schema>(queryKeys.schema(id), updater(previous));
  return { previous };
}

export function useCreateTable(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t add the table" },
    mutationFn: (data: CreateTableRequest) => createTable(schemaId, data).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}

export function useUpdateTable(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t save the table" },
    mutationFn: (data: UpdateTableRequest & { id: string }) => updateTable(schemaId, data).then((r) => r.data),
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: queryKeys.schema(schemaId) });
      return applyOptimistic(qc, schemaId, (s) => ({
        ...s,
        tables: s.tables.map((t) => (t.id === data.id ? { ...t, ...data } : t)),
      }));
    },
    onError: (_e, _data, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.schema(schemaId), ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.schema(schemaId) }),
  });
}

export function useDeleteTable(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t delete the table" },
    mutationFn: (tableId: string) => deleteTable(schemaId, tableId).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}

export function useCreateColumn(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t add the column" },
    mutationFn: (data: CreateColumnRequest) => createColumn(schemaId, data).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}

export function useUpdateColumn(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateColumnRequest & { id: string }) => updateColumn(schemaId, data).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}

export function useDeleteColumn(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t delete the column" },
    mutationFn: (columnId: string) => deleteColumn(schemaId, columnId).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}

export function useCreateRelationship(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateRelationshipRequest) =>
      createRelationship(schemaId, data).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}

export function useUpdateRelationship(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t save the relationship" },
    mutationFn: ({ id, ...patch }: { id: string } & Partial<CreateRelationshipRequest>) =>
      updateRelationship(schemaId, id, patch).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}

export function useDeleteRelationship(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { errorTitle: "Couldn’t delete the relationship" },
    mutationFn: (relationshipId: string) =>
      deleteRelationship(schemaId, relationshipId).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(queryKeys.schema(schemaId), data),
  });
}
