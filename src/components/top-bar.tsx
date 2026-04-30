"use client";

import { Boxes, Play, Save, Square } from "lucide-react";
import { useSchemaStore } from "@/lib/store";

export function TopBar(): React.ReactElement {
  const status = useSchemaStore((s) => s.progress.status);
  const start = useSchemaStore((s) => s.startMockGeneration);
  const reset = useSchemaStore((s) => s.resetProgress);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-panel px-5">
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-accent to-accent-2">
          <Boxes className="h-5 w-5 text-white" />
        </div>
        <div className="flex flex-col leading-none">
          <span className="text-sm font-semibold tracking-tight">Relatrix</span>
          <span className="text-[11px] text-muted">
            Cross-Referenced Database Generator
          </span>
        </div>
        <span className="ml-3 rounded-md border border-border bg-panel-2 px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted">
          v1.0 · MVP
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex items-center gap-2 rounded-md border border-border bg-panel-2 px-3 py-1.5 text-xs text-foreground hover:bg-[#1d2230]"
        >
          <Save className="h-3.5 w-3.5" />
          Save Schema
        </button>
        {status === "running" ? (
          <button
            type="button"
            onClick={reset}
            className="flex items-center gap-2 rounded-md bg-danger px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <Square className="h-3.5 w-3.5" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={start}
            className="flex items-center gap-2 rounded-md bg-gradient-to-r from-accent to-accent-2 px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <Play className="h-3.5 w-3.5" />
            Generate Data
          </button>
        )}
      </div>
    </header>
  );
}
