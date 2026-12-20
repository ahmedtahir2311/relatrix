"use client";

import { Play, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBytes, formatDuration, formatNumber } from "@/lib/utils";
import type { GenerationEstimate } from "@/types/generation.types";
import type { Schema } from "@/types/schema.types";

interface Props {
  open: boolean;
  schema: Schema;
  estimate: GenerationEstimate | null;
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
}

export function EstimateDialog({
  open,
  schema,
  estimate,
  onConfirm,
  onCancel,
  pending,
}: Props): React.ReactElement {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" /> Confirm Generation
            </span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Review estimated rows and insert order, then confirm to start generation.
          </DialogDescription>
        </DialogHeader>

        {!estimate ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            Computing estimate…
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-3 gap-3 text-[11px]">
              <Stat label="Total rows" value={formatNumber(estimate.totalRows)} highlight />
              <Stat label="Est. duration" value={formatDuration(estimate.estimatedDurationMs)} />
              <Stat label="Est. size" value={formatBytes(estimate.estimatedSizeBytes)} />
            </div>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Insert order
              </div>
              <div className="rounded-md border border-border bg-panel-2 p-2 font-mono text-[10px]">
                {estimate.insertOrder.map((tid, i) => {
                  const t = schema.tables.find((x) => x.id === tid);
                  return (
                    <div key={tid} className="flex items-center justify-between py-0.5">
                      <span>
                        <span className="mr-2 text-muted-foreground">{i + 1}.</span>
                        {t?.name ?? tid}
                      </span>
                      <span className="text-muted-foreground">
                        {formatNumber(estimate.perTable[tid] ?? 0)} rows
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground">
              The job will run in the background. You can navigate away — the running
              indicator stays in the header.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={!estimate || pending}>
            <Play className="mr-2 h-3.5 w-3.5" />
            {pending ? "Starting…" : "Start Generation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}): React.ReactElement {
  return (
    <div>
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div className={highlight ? "font-mono text-sm text-primary" : "font-mono text-sm"}>
        {value}
      </div>
    </div>
  );
}
