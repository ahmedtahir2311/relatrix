"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { getIntegrations, removeIntegration, saveAi, saveEmail, saveErrors, saveSandbox } from "../api/integrations.api";

export function useIntegrations() {
  return useQuery({ queryKey: queryKeys.integrations(), queryFn: () => getIntegrations().then((r) => r.data) });
}

function useIntegrationMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.integrations() }),
        // What the Lab can run depends on it
        qc.invalidateQueries({ queryKey: queryKeys.labInfo() }),
      ]),
  });
}

export const useSaveAi = () => useIntegrationMutation(saveAi);
export const useSaveSandbox = () => useIntegrationMutation(saveSandbox);
export const useSaveEmail = () => useIntegrationMutation(saveEmail);
export const useSaveErrors = () => useIntegrationMutation(saveErrors);
export const useRemoveIntegration = () => useIntegrationMutation(removeIntegration);
