"use client";

import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { GenerationProgressView } from "@/features/generation/components/generation-progress-view";

interface Props {
  params: Promise<{ id: string }>;
}

function GenerationPageInner({ id }: { id: string }): React.ReactElement {
  const searchParams = useSearchParams();
  const jobId = searchParams.get("jobId");

  return (
    <GenerationProgressView
      schemaId={id}
      jobId={jobId}
      backHref={`/schemas/${id}`}
      backLabel="Back"
      emptyStateHint="the schema editor"
      emptyStateCtaLabel="Open editor"
    />
  );
}

export default function GenerationPage({ params }: Props): React.ReactElement {
  const { id } = use(params);

  return (
    <ErrorBoundary>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        }
      >
        <GenerationPageInner id={id} />
      </Suspense>
    </ErrorBoundary>
  );
}
