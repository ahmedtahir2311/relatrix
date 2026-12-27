"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { decideProposal, listProposals } from "../api/proposals.api";

/** An assistant can send one while the editor is open. */
const LOOK_EVERY = 10_000;

export const useProposals = (schemaId: string) =>
  useQuery({ queryKey: queryKeys.proposals(schemaId), queryFn: () => listProposals(schemaId).then((r) => r.data), refetchInterval: LOOK_EVERY });

export function useDecideProposal(schemaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => decideProposal(id, accept),
    // Also when it failed: someone may have answered it in another tab
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.proposals(schemaId) }),
  });
}
