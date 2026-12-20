"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MigrationPreview } from "@/types/migration.types";

interface Props {
  open: boolean;
  preview: MigrationPreview | null;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function PreviewDialog({ open, preview, pending, onConfirm, onCancel }: Props): React.ReactElement {
  const onCopy = async (): Promise<void> => {
    if (!preview) return;
    await navigator.clipboard.writeText(preview.fullSql);
    toast.success("SQL copied to clipboard");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="flex max-h-[80vh] flex-col gap-0 p-0 sm:max-w-[720px]">
        <DialogHeader className="border-b border-border px-6 py-4">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base">Migration Preview</DialogTitle>
            {preview && (
              <span className="text-[11px] text-muted-foreground">
                {preview.tables.length} tables · {preview.totalStatements} statements
              </span>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          {preview ? (
            <div className="divide-y divide-border/60">
              {preview.tables.map((t) => (
                <div key={t.tableId} className="px-6 py-4">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {t.tableName}
                    </span>
                  </div>
                  <pre className="overflow-x-auto rounded-md border border-border bg-panel-2 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                    {t.sql}
                  </pre>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
              No preview available.
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border px-6 py-4">
          <Button variant="ghost" size="sm" onClick={onCopy} disabled={!preview} className="mr-auto gap-1.5">
            <Copy className="h-3.5 w-3.5" />
            Copy SQL
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={pending || !preview}>
            {pending ? "Running…" : "Run Migration"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
