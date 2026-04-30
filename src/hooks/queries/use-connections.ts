"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/api/client";
import {
  createConnection,
  deleteConnection,
  listConnections,
  testConnection,
  updateConnection,
} from "@/api/connections.api";
import type {
  CreateConnectionRequest,
  UpdateConnectionRequest,
} from "@/types/connection.types";

export function useConnectionsList() {
  return useQuery({
    queryKey: queryKeys.connections(),
    queryFn: () => listConnections().then((r) => r.data),
  });
}

export function useCreateConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateConnectionRequest) => createConnection(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.connections() }),
  });
}

export function useUpdateConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateConnectionRequest) => updateConnection(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.connections() }),
  });
}

export function useDeleteConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteConnection(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.connections() }),
  });
}

export function useTestConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => testConnection(id).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.connections() }),
  });
}
