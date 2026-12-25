"use client";

import { CheckCircle2, Download, Loader2, Square, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type GenerationStatus, useGenerationStore } from "../stores/generation.store";
import { useCancelGeneration } from "../hooks/use-generations";
import { saveJobExport } from "../lib/save-job-export";
import { toast } from "sonner";
import { formatBytes, formatDuration, formatNumber, cn } from "@/lib/utils";
import { ProgressBar } from "./progress-bar";
import { TableProgressList } from "./table-progress-list";

const STATUS_NOTE: Record<GenerationStatus, string> = {
  idle: "Not started",
  connecting: "Connecting to the job…",
  running: "Preparing the first table…",
  completed: "All tables finished",
  failed: "Stopped by an error",
  cancelled: "Cancelled before it finished",
};

export function ProgressConsole(): React.ReactElement {
  const status = useGenerationStore((s) => s.status);
  const overall = useGenerationStore((s) => s.overall);
  const currentTable = useGenerationStore((s) => s.currentTable);
  const exportInfo = useGenerationStore((s) => s.exportInfo);
  const errorInfo = useGenerationStore((s) => s.errorInfo);
  const log = useGenerationStore((s) => s.log);
  const jobId = useGenerationStore((s) => s.jobId);
  const cancel = useCancelGeneration();

  const statusBadge = (() => {
    switch (status) {
      case "running":
        return <Badge className="bg-primary/20 text-brand"><Loader2 className="h-3 w-3 animate-spin" />Running</Badge>;
      case "completed":
        return <Badge className="bg-success/20 text-success"><CheckCircle2 className="h-3 w-3" />Completed</Badge>;
      case "failed":
        return <Badge className="bg-danger/20 text-danger"><XCircle className="h-3 w-3" />Failed</Badge>;
      case "cancelled":
        return <Badge variant="secondary"><Square className="h-3 w-3" />Cancelled</Badge>;
      case "connecting":
        return <Badge variant="secondary"><Loader2 className="h-3 w-3 animate-spin" />Connecting</Badge>;
      default:
        return <Badge variant="secondary">Idle</Badge>;
    }
  })();

  return (
    <section
      aria-label="Generation progress"
      className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto p-4 sm:p-6 lg:grid-cols-3 lg:overflow-hidden"
    >
      <div className="space-y-4 lg:col-span-2 lg:overflow-y-auto">
        <div className="rounded-lg border border-border bg-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-medium text-muted-foreground">Rows generated</h2>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {formatNumber(overall.rowsGenerated)}
                <span className="ml-2 text-sm text-muted-foreground">
                  / {formatNumber(overall.rowsEstimated)} rows
                </span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {currentTable ? `Working on ${currentTable}` : STATUS_NOTE[status]}
              </div>
            </div>
            {/* Announces the status only; the counters would talk without pause */}
            <div role="status">{statusBadge}</div>
          </div>
          <ProgressBar value={overall.percent} label="Overall progress" />
          <div className="mt-3 grid grid-cols-3 gap-3 text-[11px]">
            <Stat label="Throughput" value={overall.rowsPerSecond > 0 ? `${formatNumber(Math.round(overall.rowsPerSecond))} rows/s` : "—"} />
            <Stat label="Elapsed" value={overall.elapsedMs > 0 ? formatDuration(overall.elapsedMs) : "—"} />
            <Stat
              label="Time left"
              value={
                overall.estimatedRemainingMs // null or 0: the server sent no estimate
                  ? formatDuration(overall.estimatedRemainingMs)
                  : "—"
              }
            />
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-medium text-muted-foreground">
            Tables
          </div>
          <TableProgressList />
        </div>

        {exportInfo && status === "completed" && (
          <div className="rounded-lg border border-success/40 bg-success/5 p-4">
            <div className="mb-2 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <span className="text-sm font-medium">Generation complete</span>
            </div>
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div>
                <div className="text-xs font-medium text-muted-foreground">Format</div>
                <div className="font-mono">{exportInfo.format}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground">File</div>
                <div className="truncate font-mono">{exportInfo.fileName ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground">Size</div>
                <div className="font-mono">
                  {exportInfo.fileSizeBytes != null ? formatBytes(exportInfo.fileSizeBytes) : "—"}
                </div>
              </div>
            </div>
            <Button className="mt-3" size="sm" onClick={async () => {
              if (!jobId) return;
              try {
                await saveJobExport(jobId, exportInfo.fileName ?? `export-${jobId}.${(exportInfo.format ?? "txt").toLowerCase()}`);
              } catch (err) {
                toast.error("Download failed", { description: String((err as Error).message ?? err) });
              }
            }}>
              <Download className="h-3.5 w-3.5" />
              Download
            </Button>
          </div>
        )}

        {errorInfo && (
          <div className="rounded-lg border border-danger/40 bg-danger/5 p-4">
            <div className="mb-1 flex items-center gap-2">
              <XCircle className="h-4 w-4 text-danger" />
              <span className="text-sm font-medium text-danger">{errorInfo.code}</span>
            </div>
            <p className="text-xs text-muted-foreground">{errorInfo.message}</p>
          </div>
        )}
      </div>

      <div className="flex min-h-64 flex-col gap-3 overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="text-xs font-medium text-muted-foreground">
            Event log
          </div>
          {status === "running" && jobId && (
            <Button
              size="sm"
              variant="destructive"
              disabled={cancel.isPending}
              onClick={() =>
                cancel.mutate(jobId, {
                  onError: (err) => toast.error("Couldn’t cancel the job", { description: err.message }),
                })
              }
                          >
              <Square className="h-3 w-3" />
              {cancel.isPending ? "Cancelling…" : "Cancel job"}
            </Button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto rounded-md border border-border bg-sidebar p-3 font-mono text-xs leading-relaxed">
          {log.length === 0 ? (
            <span className="text-muted-foreground">Waiting for the first event…</span>
          ) : (
            log.map((l, i) => (
              <div
                key={i}
                className={cn(
                  l.level === "error" && "text-danger",
                  l.level === "warn" && "text-warn",
                  l.level === "info" && "text-muted-foreground",
                )}
              >
                <span className="text-muted-foreground">
                  {new Date(l.ts).toLocaleTimeString()} ·{" "}
                </span>
                {l.message}
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm text-foreground tabular-nums">{value}</div>
    </div>
  );
}
