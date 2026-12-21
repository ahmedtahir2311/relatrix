"use client";

import Link from "next/link";
import { CheckCircle2, Clock, Download, XCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useGenerationsList } from "@/hooks/queries/use-generations";
import { downloadExport } from "@/api/exports.api";
import { formatBytes, formatNumber } from "@/lib/utils";

interface Props {
  schemaId?: string;
  limit?: number;
}

export function ExportHistory({ schemaId, limit }: Props): React.ReactElement {
  const list = useGenerationsList(schemaId);

  if (list.isLoading) {
    return (
      <div className="p-6">
        <LoadingSpinner label="Loading history" />
      </div>
    );
  }

  const items = limit ? list.data?.slice(0, limit) : list.data;
  if (!items?.length) {
    return (
      <EmptyState
        icon={Clock}
        title="No exports yet"
        description="Run a generation to populate the history."
      />
    );
  }

  const onDownload = async (jobId: string, fileName?: string, format?: string): Promise<void> => {
    try {
      const blob = await downloadExport(jobId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName ?? `export-${jobId}.${(format ?? "txt").toLowerCase()}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error("Download failed", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <div className="space-y-2">
      {items.map((j) => {
        const StatusIcon =
          j.status === "completed" ? CheckCircle2 : j.status === "failed" ? XCircle : Clock;
        const colorClass =
          j.status === "completed"
            ? "text-success"
            : j.status === "failed"
              ? "text-danger"
              : "text-muted-foreground";
        return (
          <div
            key={j.id}
            className="flex items-center justify-between rounded-md border border-border bg-panel p-3"
          >
            <div className="flex items-center gap-3">
              <StatusIcon className={`h-4 w-4 ${colorClass}`} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs">{j.schemaName}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {j.config.exportFormat}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    seed {j.config.seed}
                  </Badge>
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {formatNumber(j.rowsGenerated)} rows ·{" "}
                  {j.exportInfo?.fileSizeBytes != null
                    ? `${formatBytes(j.exportInfo.fileSizeBytes)} · `
                    : ""}
                  {formatDistanceToNow(new Date(j.createdAt), { addSuffix: true })}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {j.status === "completed" && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7"
                  onClick={() =>
                    onDownload(j.id, j.exportInfo?.fileName, j.config.exportFormat)
                  }
                >
                  <Download className="mr-1 h-3 w-3" />
                  Download
                </Button>
              )}
              <Link href={`/schemas/${j.schemaId}/generate?jobId=${j.id}`}>
                <Button size="sm" variant="ghost" className="h-7 text-[11px]">
                  Open
                </Button>
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
