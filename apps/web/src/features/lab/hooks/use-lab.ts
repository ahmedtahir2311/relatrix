"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { getLabInfo, getLabRun, listLabRuns, rewindLabRun, startLabRun, stopLabRun } from "../api/lab.api";
import type { LabKind, LabRun, StartLabRunRequest } from "@relatrix/contracts";

const POLL_MS = 1_000;

export const isActive = (run: Pick<LabRun, "status"> | undefined): boolean => run?.status === "pending" || run?.status === "running";

export function useLabInfo() {
  return useQuery({ queryKey: queryKeys.labInfo(), queryFn: () => getLabInfo().then((r) => r.data), staleTime: Infinity });
}

export function useLabRuns(kind: LabKind, schemaId?: string) {
  return useQuery({
    queryKey: [...queryKeys.labRuns(), "list", { kind, schemaId }],
    queryFn: () => listLabRuns({ kind, schemaId, limit: 10 }).then((r) => r.data),
  });
}

/** Asked again every second while it is going. */
export function useLabRun(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.labRun(id ?? "none"),
    queryFn: () => getLabRun(id as string).then((r) => r.data),
    enabled: Boolean(id),
    refetchInterval: (query) => (isActive(query.state.data) ? POLL_MS : false),
  });
}

/** What the three actions have in common: they answer with the run as it is now. */
function useRunMutation<T>(work: (input: T) => Promise<LabRun>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: work,
    onSuccess: (run) => {
      qc.setQueryData(queryKeys.labRun(run.id), run);
      qc.invalidateQueries({ queryKey: [...queryKeys.labRuns(), "list"] });
    },
  });
}

export const useStartLabRun = () => useRunMutation((request: StartLabRunRequest) => startLabRun(request).then((r) => r.data));
export const useStopLabRun = () => useRunMutation((id: string) => stopLabRun(id).then((r) => r.data));
export const useRewindLabRun = () => useRunMutation((id: string) => rewindLabRun(id).then((r) => r.data));

/** The tables that the latest query test of a schema found slow. */
export function useSlowTables(schemaId: string): string[] {
  const runs = useLabRuns("queries", schemaId);
  const report = runs.data?.find((r) => r.status === "completed")?.report;
  return report?.kind === "queries" ? report.slowTableIds : NONE;
}
const NONE: string[] = [];
