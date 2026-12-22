"use client";

import { useEffect } from "react";
import { getGenerationTransport } from "../api/generation-transport";
import { useGenerationStore } from "../stores/generation.store";

/**
 * Subscribes to live generation events for the given job.
 * Transport is pluggable via setGenerationTransport (mock now, real WS later).
 */
export function useGenerationProgress(jobId: string | null): void {
  const startJob = useGenerationStore((s) => s.startJob);
  const applyEvent = useGenerationStore((s) => s.applyEvent);
  const status = useGenerationStore((s) => s.status);
  const currentJobId = useGenerationStore((s) => s.jobId);

  useEffect(() => {
    if (!jobId) return;
    if (currentJobId !== jobId) {
      startJob(jobId);
      const transport = getGenerationTransport();
      const unsubscribe = transport.subscribe(jobId, applyEvent);
      return () => unsubscribe();
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  void status;
}
