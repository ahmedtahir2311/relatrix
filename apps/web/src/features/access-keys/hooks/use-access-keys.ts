"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { createAccessKey, deleteAccessKey, getAccessLog, listAccessKeys } from "../api/access-keys.api";

export const useAccessKeys = () => useQuery({ queryKey: queryKeys.accessKeys(), queryFn: () => listAccessKeys().then((r) => r.data) });

export const useAccessLog = (page: number, enabled: boolean) =>
  useQuery({ queryKey: queryKeys.accessLog(page), queryFn: () => getAccessLog(page), enabled, placeholderData: keepPreviousData, staleTime: 0 });

function useKeyMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.accessKeys() }) });
}

export const useCreateAccessKey = () => useKeyMutation(createAccessKey);
export const useDeleteAccessKey = () => useKeyMutation(deleteAccessKey);
