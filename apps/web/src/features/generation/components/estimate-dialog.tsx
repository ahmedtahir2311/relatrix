"use client";

import { Play } from "lucide-react";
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
import { RowCountWarnings } from "./row-count-warnings";
import type {
  GenerationEstimate,
  Schema,
} from "@relatrix/contracts";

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
            Start this generation?
          </DialogTitle>
          <DialogDescription className="sr-only">
            Review estimated rows and insert order, then confirm to start generation.
          </DialogDescription>
        </DialogHeader>

        {!estimate ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            Estimating…
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <dl className="grid grid-cols-3 gap-3">
              <Stat label="Rows" value={formatNumber(estimate.totalRows)} />
              <Stat label="Estimated time" value={formatDuration(estimate.estimatedDurationMs)} />
              <Stat label="Estimated size" value={formatBytes(estimate.estimatedSizeBytes)} />
            </dl>

            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                Tables, in insert order
              </div>
              <div className="max-h-60 overflow-y-auto rounded-md border border-border bg-panel-2 px-3 py-1.5 font-mono text-xs">
                {estimate.insertOrder.map((tid, i) => {
                  const t = schema.tables.find((x) => x.id === tid);
                  return (
                    <div key={tid} className="flex items-center justify-between gap-3 py-1 tabular-nums">
                      <span>
                        <span className="mr-2 text-muted-foreground">{i + 1}.</span>
                        {t?.name ?? tid}
                      </span>
                      <span className="text-muted-foreground">
                        {formatNumber(estimate.perTable[tid] ?? 0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <RowCountWarnings warnings={estimate.warnings} />

            <p className="text-xs text-pretty text-muted-foreground">
              This runs in the background. You can leave the page; the header shows its progress.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={!estimate || pending}>
            <Play className="h-3.5 w-3.5" />
            {pending ? "Starting…" : "Start generation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
