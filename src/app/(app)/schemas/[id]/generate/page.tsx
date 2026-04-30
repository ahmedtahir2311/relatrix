"use client";

import { use } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ProgressConsole } from "@/components/generation/progress-console";
import { EmptyState } from "@/components/ui/empty-state";
import { useGenerationProgress } from "@/hooks/use-generation-progress";
import { useGenerationStore } from "@/stores/generation.store";
import { useSchema } from "@/hooks/queries/use-schemas";
import { Activity } from "lucide-react";

interface Props {
  params: Promise<{ id: string }>;
}

export default function GenerationPage({ params }: Props): React.ReactElement {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const jobId = searchParams.get("jobId");
  const status = useGenerationStore((s) => s.status);
  const reset = useGenerationStore((s) => s.reset);
  const schema = useSchema(id);

  useGenerationProgress(jobId);

  return (
    <ErrorBoundary>
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex h-12 items-center justify-between border-b border-border bg-panel/60 px-4">
          <div className="flex items-center gap-3">
            <Link href={`/schemas/${id}`}>
              <Button size="sm" variant="ghost" className="h-7 px-2">
                <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Back
              </Button>
            </Link>
            <span className="font-mono text-sm font-semibold">
              {schema.data?.name ?? "Schema"}
            </span>
            <span className="text-xs text-muted-foreground">
              · Generation {jobId ?? "(no job)"}
            </span>
          </div>
          {status === "failed" && (
            <Button size="sm" onClick={() => reset()}>
              <RefreshCw className="mr-2 h-3.5 w-3.5" /> Retry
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
              description="Start a generation from the schema editor."
              action={
                <Link href={`/schemas/${id}`}>
                  <Button size="sm" variant="secondary">
                    Open editor
                  </Button>
                </Link>
              }
            />
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
