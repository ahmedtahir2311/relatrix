import { Database, FileCode2, FileJson, FileSpreadsheet, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ExportFormat, GenerationJobStatus } from "@relatrix/contracts";

const STATUS: Record<GenerationJobStatus, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-panel-3 text-muted-foreground" },
  running: { label: "Running", className: "bg-info/15 text-info" },
  completed: { label: "Completed", className: "bg-success/15 text-success" },
  failed: { label: "Failed", className: "bg-danger/15 text-danger-soft" },
  cancelled: { label: "Cancelled", className: "bg-panel-3 text-muted-foreground" },
};

const FORMAT: Record<ExportFormat, { label: string; icon: LucideIcon }> = {
  SQL: { label: "SQL", icon: FileCode2 },
  CSV: { label: "CSV", icon: FileSpreadsheet },
  JSON: { label: "JSON", icon: FileJson },
  DIRECT_SEED: { label: "Direct seed", icon: Database },
};

export function JobStatusBadge({ status }: { status: GenerationJobStatus }): React.ReactElement {
  const { label, className } = STATUS[status] ?? STATUS.pending;
  return <Badge className={cn("border-0", className)}>{label}</Badge>;
}

export function FormatLabel({ format }: { format: ExportFormat }): React.ReactElement {
  const { label, icon: Icon } = FORMAT[format];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
