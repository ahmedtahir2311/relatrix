"use client";

import { use, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { ProgressConsole } from "@/components/generation/progress-console";
import { useGenerationProgress } from "@/hooks/use-generation-progress";
import { useGenerationStore } from "@/stores/generation.store";
import { useSchema } from "@/hooks/queries/use-schemas";

interface Props {
  params: Promise<{ id: string }>;
}

export default function GenerationPage({ params }: Props): React.ReactElement {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const jobId = searchParams.get("jobId");
  const reset = useGenerationStore((s) => s.reset);
  const schema = useSchema(id);

  useEffect(() => {
    return () => reset();
  }, [reset]);

  useGenerationProgress(jobId);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-12 items-center justify-between border-b border-border bg-panel/60 px-4">
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm font-semibold">
            {schema.data?.name ?? "Schema"}
          </span>
          <span className="text-xs text-muted-foreground">
            · Generation {jobId ?? "(no job)"}
          </span>
        </div>
      </div>
      {jobId ? (
        <ProgressConsole />
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          No job specified. Start a generation from the schema editor.
        </div>
      )}
    </div>
  );
}
