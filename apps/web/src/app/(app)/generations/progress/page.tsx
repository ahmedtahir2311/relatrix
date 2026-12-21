"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { GenerationProgressView } from "@/features/generation/components/generation-progress-view";

function GenerationProgressInner(): React.ReactElement {
  const searchParams = useSearchParams();
  const jobId = searchParams.get("jobId");
  const schemaId = searchParams.get("schemaId");

  return (
    <GenerationProgressView
      schemaId={schemaId}
      jobId={jobId}
      backHref="/generations"
      backLabel="Generations"
      emptyStateHint="the Generations page"
      emptyStateCtaLabel="Go to Generations"
    />
  );
}

export default function GenerationProgressPage(): React.ReactElement {
  return (
    <ErrorBoundary>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        }
      >
        <GenerationProgressInner />
      </Suspense>
    </ErrorBoundary>
  );
}
