"use client";

import { useEffect } from "react";
import { useGenerationStore } from "../stores/generation.store";

/**
 * Makes `jobId` the job the store follows. <GenerationWatcher>, mounted once
 * in the app shell, holds the subscription, so progress keeps arriving after
 * the user leaves the progress page.
 */
export function useGenerationProgress(jobId: string | null): void {
  const startJob = useGenerationStore((s) => s.startJob);

  useEffect(() => {
    if (jobId && useGenerationStore.getState().jobId !== jobId) startJob(jobId);
  }, [jobId, startJob]);
}
