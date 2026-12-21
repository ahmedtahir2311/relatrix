"use client";

import { CheckCircle2, Download, Loader2, Square, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGenerationStore } from "@/stores/generation.store";
import { useCancelGeneration } from "@/hooks/queries/use-generations";
import { downloadExport } from "@/api/exports.api";
import { toast } from "sonner";
import { formatBytes, formatDuration, formatNumber, cn } from "@/lib/utils";
import { ProgressBar } from "./progress-bar";
import { TableProgressList } from "./table-progress-list";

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
        return <Badge className="bg-primary/20 text-primary"><Loader2 className="mr-1 h-3 w-3 animate-spin" />running</Badge>;
      case "completed":
        return <Badge className="bg-success/20 text-success"><CheckCircle2 className="mr-1 h-3 w-3" />completed</Badge>;
      case "failed":
        return <Badge className="bg-danger/20 text-danger"><XCircle className="mr-1 h-3 w-3" />failed</Badge>;
      case "cancelled":
        return <Badge variant="secondary"><Square className="mr-1 h-3 w-3" />cancelled</Badge>;
      case "connecting":
        return <Badge variant="secondary"><Loader2 className="mr-1 h-3 w-3 animate-spin" />connecting</Badge>;
      default:
        return <Badge variant="secondary">idle</Badge>;
    }
  })();

  return (
    <div
      role="region"
      aria-live="polite"
      aria-label="Generation progress"
      className="grid h-full grid-cols-1 gap-4 overflow-hidden p-6 lg:grid-cols-3"
    >
      <div className="space-y-4 lg:col-span-2 lg:overflow-y-auto">
        <div className="rounded-lg border border-border bg-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Overall</div>
              <div className="mt-1 font-mono text-2xl font-semibold">
                {formatNumber(overall.rowsGenerated)}
                <span className="ml-2 text-sm text-muted-foreground">
                  / {formatNumber(overall.rowsEstimated)} rows
                </span>
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {currentTable ? `Current: ${currentTable}` : "—"}
              </div>
            </div>
            {statusBadge}
          </div>
          <ProgressBar value={overall.percent} />
          <div className="mt-3 grid grid-cols-3 gap-3 text-[11px]">
            <Stat label="Throughput" value={`${formatNumber(Math.round(overall.rowsPerSecond))} rows/s`} />
            <Stat label="Elapsed" value={formatDuration(overall.elapsedMs)} />
            <Stat
              label="ETA"
              value={
                overall.estimatedRemainingMs != null
                  ? formatDuration(overall.estimatedRemainingMs)
                  : "—"
              }
            />
          </div>
        </div>

        <div>
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Table Progress
          </div>
          <TableProgressList />
        </div>

        {exportInfo && status === "completed" && (
          <div className="rounded-lg border border-success/40 bg-success/5 p-4">
            <div className="mb-2 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <span className="text-sm font-medium">Generation complete</span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-[10px] uppercase text-muted-foreground">Format</div>
                <div className="font-mono">{exportInfo.format}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-muted-foreground">File</div>
                <div className="truncate font-mono">{exportInfo.fileName ?? "—"}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-muted-foreground">Size</div>
                <div className="font-mono">
                  {exportInfo.fileSizeBytes != null ? formatBytes(exportInfo.fileSizeBytes) : "—"}
                </div>
              </div>
            </div>
            <Button className="mt-3" size="sm" onClick={async () => {
              if (!jobId) return;
              try {
                const blob = await downloadExport(jobId);
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = exportInfo.fileName ?? `export-${jobId}.${(exportInfo.format ?? "txt").toLowerCase()}`;
                a.click();
                URL.revokeObjectURL(url);
              } catch (err) {
                toast.error("Download failed", { description: String((err as Error).message ?? err) });
              }
            }}>
              <Download className="mr-2 h-3.5 w-3.5" />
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

      <div className="flex flex-col gap-3 overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Event Log
          </div>
          {status === "running" && jobId && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => cancel.mutate(jobId)}
              className="h-7 text-[11px]"
            >
              <Square className="mr-1 h-3 w-3" />
              Cancel
            </Button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto rounded-md border border-border bg-[#0a0c12] p-3 font-mono text-[10px]">
          {log.length === 0 ? (
            <span className="text-muted-foreground">No events yet · awaiting WebSocket…</span>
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
                <span className="text-foreground/40">
                  {new Date(l.ts).toLocaleTimeString()} ·{" "}
                </span>
                {l.message}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div className="font-mono text-foreground">{value}</div>
    </div>
  );
}
