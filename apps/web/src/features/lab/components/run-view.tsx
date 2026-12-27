"use client";

import { Loader2, RotateCcw, Square, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { formatRelative } from "@/lib/utils";
import { isActive, useLabRun, useRewindLabRun, useStopLabRun } from "../hooks/use-lab";
import { LiveReportView } from "./reports/live-report";
import { QueriesReportView } from "./reports/queries-report";
import { RehearsalReportView } from "./reports/rehearsal-report";
import { TenantsReportView } from "./reports/tenants-report";
import type { LabReport, StartLabRunRequest } from "@relatrix/contracts";

interface Props {
  runId: string;
  onAgain: (request: StartLabRunRequest) => void;
}

/** One run: how far it is, then what it found. */
export function RunView({ runId, onAgain }: Props): React.ReactElement {
  const query = useLabRun(runId);
  const stop = useStopLabRun();
  const rewind = useRewindLabRun();
  const [confirming, setConfirming] = useState(false);

  if (query.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading the run…</p>;
  if (query.isError) return <ErrorState title="Couldn’t load the run" error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  const run = query.data;
  const active = isActive(run);
  const live = run.report?.kind === "live" ? run.report : null;

  const onStop = async (): Promise<void> => {
    try {
      await stop.mutateAsync(run.id);
    } catch (err) {
      toast.error("Couldn’t stop it", { description: (err as Error).message });
    }
  };
  const onRewind = async (): Promise<boolean> => {
    try {
      await rewind.mutateAsync(run.id);
      return true;
    } catch (err) {
      toast.error("Couldn’t take the rows out", { description: (err as Error).message });
      return false;
    } finally {
      setConfirming(false);
    }
  };

  return (
    <article className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 translate="no" className="font-mono text-sm font-semibold">{run.schemaName}</h2>
          <p className="text-xs text-muted-foreground">{STATUS[run.status]}, {formatRelative(run.createdAt)}</p>
        </div>
        <div className="flex gap-2">
          {active && <Button size="sm" variant="outline" onClick={() => void onStop()} disabled={stop.isPending}><Square aria-hidden="true" />{stop.isPending ? "Stopping…" : "Stop"}</Button>}
          {!active && live && !live.rewound && live.inserted > 0 && (
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)}><Undo2 aria-hidden="true" />Take the rows out</Button>
          )}
          {!active && (
            <Button size="sm" variant="ghost" disabled={rewind.isPending} onClick={() => void (live && !live.rewound && live.inserted > 0 ? onRewind().then((ok) => ok && onAgain(run.config)) : onAgain(run.config))}>
              <RotateCcw aria-hidden="true" />{live ? "Replay" : "Run again"}
            </Button>
          )}
        </div>
      </header>

      {active && (
        <div>
          <p role="status" className="flex items-center gap-2 text-[13px]"><Loader2 className="size-3.5 animate-spin" aria-hidden="true" />{run.progress.message}</p>
          <div role="progressbar" aria-label="Progress" aria-valuenow={run.progress.percent} aria-valuemin={0} aria-valuemax={100} className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-panel-3">
            <div className="h-full origin-left rounded-full bg-primary transition-transform duration-300" style={{ transform: `scaleX(${run.progress.percent / 100})` }} />
          </div>
        </div>
      )}
      {run.error && <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs break-words text-danger-soft">{run.error}</p>}
      {run.report && <Report report={run.report} />}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Take these rows out?"
        description={`Deletes the ${live?.inserted ?? 0} rows this run added to your database, and anything you linked to them that is set to go along.`}
        confirmLabel="Take them out"
        pendingLabel="Taking them out…"
        pending={rewind.isPending}
        onConfirm={() => void onRewind()}
      />
    </article>
  );
}

const STATUS = { pending: "Waiting for its turn", running: "Running", completed: "Finished", failed: "Failed", cancelled: "Stopped" } as const;

function Report({ report }: { report: LabReport }): React.ReactElement {
  switch (report.kind) {
    case "rehearsal": return <RehearsalReportView report={report} />;
    case "queries": return <QueriesReportView report={report} />;
    case "tenants": return <TenantsReportView report={report} />;
    case "live": return <LiveReportView report={report} />;
  }
}
