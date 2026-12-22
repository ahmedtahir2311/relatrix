"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import {
  createConnection,
  deleteConnection,
  executeQuery,
  listConnections,
  probeConnection,
  revealCredentials,
  testConnection,
  updateConnection,
} from "../api/connections.api";
import type {
  CreateConnectionRequest,
  UpdateConnectionRequest,
} from "@relatrix/contracts";

type ProbeRequest = Omit<CreateConnectionRequest, 'name'>;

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
    mutationFn: (data: UpdateConnectionRequest & { id: string }) => updateConnection(data).then((r) => r.data),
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

export function useProbeConnection() {
  return useMutation({
    mutationFn: (data: ProbeRequest) => probeConnection(data).then((r) => r.data),
  });
}

export function useRevealCredentials() {
  return useMutation({
    mutationFn: (id: string) => revealCredentials(id).then((r) => r.data),
  });
}

export function useExecuteQuery() {
  return useMutation({
    mutationFn: ({ id, sql }: { id: string; sql: string }) =>
      executeQuery(id, sql).then((r) => r.data),
  });
}
