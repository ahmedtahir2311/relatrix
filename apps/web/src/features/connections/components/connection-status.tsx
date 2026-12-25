import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DbConnection } from "@relatrix/contracts";

const STATUS = {
  ok: { label: "Healthy", icon: CircleCheck, className: "text-success" },
  failed: { label: "Failing", icon: CircleX, className: "text-danger-soft" },
  untested: { label: "Not tested", icon: CircleDashed, className: "text-muted-foreground" },
};

export function ConnectionStatus({ status }: { status: DbConnection["status"] }): React.ReactElement {
  const { label, icon: Icon, className } = status === "ok" || status === "failed" ? STATUS[status] : STATUS.untested;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs whitespace-nowrap", className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
