"use client";

import Link from "next/link";
import { Activity, ArrowLeft, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressConsole } from "./progress-console";
import { EmptyState } from "@/components/ui/empty-state";
import { useGenerationProgress } from "../hooks/use-generation-progress";
import { useGenerationStore } from "../stores/generation.store";
import { useSchema } from "@/features/schemas/hooks/use-schemas";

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
  const reset = useGenerationStore((s) => s.reset);
  const schema = useSchema(schemaId ?? "");

  useGenerationProgress(jobId);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-12 items-center justify-between border-b border-border bg-panel/60 px-4">
        <div className="flex items-center gap-3">
          <Link href={backHref}>
            <Button size="sm" variant="ghost" className="h-7 px-2">
              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
              {backLabel}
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
            description={`Start a generation from ${emptyStateHint}.`}
            action={
              <Link href={backHref}>
                <Button size="sm" variant="secondary">
                  {emptyStateCtaLabel}
                </Button>
              </Link>
            }
          />
        </div>
      )}
    </div>
  );
}
