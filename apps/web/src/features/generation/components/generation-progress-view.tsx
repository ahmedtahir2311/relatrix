"use client";

import Link from "next/link";
import { Activity, ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JobReport } from "./report-dialog";
import { ProgressConsole } from "./progress-console";
import { EmptyState } from "@/components/ui/empty-state";
import { useGeneration } from "../hooks/use-generations";
import { useGenerationProgress } from "../hooks/use-generation-progress";
import { useGenerationStore } from "../stores/generation.store";
import { useSchema } from "@/features/schemas";

interface Props {
  schemaId: string | null;
  jobId: string | null;
  /** Where "Back" / the empty-state CTA return to. */
  backHref: string;
  /** Label for the top-nav back link, e.g. "Back" or "Generations". */
  backLabel: string;
  /** Where the empty-state hint says a job can be started, e.g. "the Generations page" or "the schema editor". */
  emptyStateHint: string;
  /** Full label for the empty-state CTA button, e.g. "Open editor" or "Go to Generations". */
  emptyStateCtaLabel: string;
}

/**
 * Live generation progress console. Shared by /schemas/[id]/generate (entered
 * from the schema editor, schemaId from the route) and /generations/progress
 * (entered from the jobs list, schemaId from the query string) — the two
 * screens only ever differed in where "Back" points and how schemaId is
 * sourced, so both routes now just supply those and render this.
 */
export function GenerationProgressView({ schemaId, jobId, backHref, backLabel, emptyStateHint, emptyStateCtaLabel }: Props): React.ReactElement {
  const status = useGenerationStore((s) => s.status);
  // Links from the header and toasts carry only the job ID
  const job = useGeneration(jobId ?? undefined);
  const ownerId = schemaId ?? job.data?.schemaId ?? undefined;
  const schema = useSchema(ownerId);

  useGenerationProgress(jobId);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-panel/60 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild size="sm" variant="ghost" className="h-7 px-2">
            <Link href={backHref}>
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>
          </Button>
          <h1 className="truncate font-mono text-sm font-semibold">
            {schema.data?.name ?? "Generation"}
          </h1>
          {jobId && (
            <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
              job {jobId.slice(0, 8)}…
            </span>
          )}
        </div>
        {jobId && status === "completed" && <JobReport jobId={jobId} name={schema.data?.name ?? "job"} />}
        {/* A failed job can't be resumed: start another from the schema */}
        {status === "failed" && (
          <Button asChild size="sm" variant="outline">
            <Link href={ownerId ? `/schemas/${ownerId}?panel=generate` : "/generations"}>
              <RefreshCw aria-hidden="true" />
              Set up a new run
            </Link>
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
            description={`Start a generation from ${emptyStateHint}.`}
            action={
              <Button asChild size="sm" variant="secondary">
                <Link href={backHref}>
                  {emptyStateCtaLabel}
                </Link>
              </Button>
            }
          />
        </div>
      )}
    </div>
  );
}
