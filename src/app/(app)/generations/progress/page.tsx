"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Activity, ArrowLeft, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ProgressConsole } from "@/components/generation/progress-console";
import { EmptyState } from "@/components/ui/empty-state";
import { useGenerationProgress } from "@/hooks/use-generation-progress";
import { useGenerationStore } from "@/stores/generation.store";
import { useSchema } from "@/hooks/queries/use-schemas";

function GenerationProgressInner(): React.ReactElement {
  const searchParams = useSearchParams();
  const jobId = searchParams.get("jobId");
  const schemaId = searchParams.get("schemaId");
  const status = useGenerationStore((s) => s.status);
  const reset = useGenerationStore((s) => s.reset);
  const schema = useSchema(schemaId ?? "");

  useGenerationProgress(jobId);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-12 items-center justify-between border-b border-border bg-panel/60 px-4">
        <div className="flex items-center gap-3">
          <Link href="/generations">
            <Button size="sm" variant="ghost" className="h-7 px-2">
              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
              Generations
            </Button>
          </Link>
          <span className="text-muted-foreground">·</span>
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span className="font-mono text-sm font-semibold">
            {schema.data?.name ?? "Schema"}
          </span>
          {jobId && (
            <span className="font-mono text-[11px] text-muted-foreground">
              job {jobId.slice(0, 8)}…
            </span>
          )}
        </div>
        {status === "failed" && (
          <Button size="sm" onClick={() => reset()}>
            <RefreshCw className="mr-2 h-3.5 w-3.5" />
            Retry
          </Button>
        )}
      </div>

      {jobId ? (
        <ProgressConsole />
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            icon={Activity}
            title="No active job"
            description="Start a generation from the Generations page."
            action={
              <Link href="/generations">
                <Button size="sm" variant="secondary">
                  Go to Generations
                </Button>
              </Link>
            }
          />
        </div>
      )}
    </div>
  );
}

export default function GenerationProgressPage(): React.ReactElement {
  return (
    <ErrorBoundary>
      <Suspense fallback={
        <div className="flex flex-1 items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }>
        <GenerationProgressInner />
      </Suspense>
    </ErrorBoundary>
  );
}
