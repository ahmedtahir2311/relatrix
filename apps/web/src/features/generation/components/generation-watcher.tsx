"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { queryKeys } from "@/lib/api-client";
import { getGenerationTransport } from "../api/generation-transport";
import { useGenerationStore } from "../stores/generation.store";

/** Follows the current job from anywhere in the app. Renders nothing. */
export function GenerationWatcher(): null {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const jobId = useGenerationStore((s) => s.jobId);
  const status = useGenerationStore((s) => s.status);
  const applyEvent = useGenerationStore((s) => s.applyEvent);

  useEffect(() => {
    if (!jobId) return;
    return getGenerationTransport().subscribe(jobId, applyEvent);
  }, [jobId, applyEvent]);

  useEffect(() => {
    if (!jobId || (status !== "completed" && status !== "failed" && status !== "cancelled")) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.generations() });

    // The progress pages show the outcome themselves
    if (pathname === "/generations/progress" || pathname.endsWith("/generate")) return;
    const view = { label: "View", onClick: () => router.push(`/generations/progress?jobId=${jobId}`) };
    if (status === "completed") toast.success("Generation complete", { action: view });
    if (status === "failed") toast.error("Generation failed", { action: view });
    // Announce once, when the status changes; not again on every navigation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, status]);

  return null;
}
