"use client";

import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { useGenerationStore } from "../stores/generation.store";
import { formatNumber } from "@/lib/utils";
import { ProgressBar } from "./progress-bar";

export function TableProgressList(): React.ReactElement {
  const insertOrder = useGenerationStore((s) => s.insertOrder);
  const tableStats = useGenerationStore((s) => s.tableStats);

  if (insertOrder.length === 0) {
    return (
      <div className="rounded-md border border-border bg-panel-2 p-4 text-center text-xs text-muted-foreground">
        Waiting for the first event…
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {insertOrder.map((tid) => {
        const ts = tableStats[tid];
        if (!ts) return null;
        const pct = ts.rowsEstimated > 0 ? (ts.rowsGenerated / ts.rowsEstimated) * 100 : 0;
        return (
          <div key={tid} className="rounded-md border border-border bg-panel-2 p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                {ts.status === "completed" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                ) : ts.status === "running" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                ) : ts.status === "failed" ? (
                  <XCircle className="h-3.5 w-3.5 text-danger" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                <span className="font-mono">{ts.tableName}</span>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {formatNumber(ts.rowsGenerated)} / {formatNumber(ts.rowsEstimated)}
              </span>
            </div>
            <ProgressBar value={pct} size="sm" label={`${ts.tableName} progress`} />
          </div>
        );
      })}
    </div>
  );
}
