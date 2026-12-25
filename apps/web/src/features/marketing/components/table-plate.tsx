import { KeyRound, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PlateColumn {
  name: string;
  type: string;
  key?: "primary" | "foreign";
}

/** A table as the editor draws it. */
export function TablePlate({ name, color, columns, className }: {
  name: string;
  color: string;
  columns: PlateColumn[];
  className?: string;
}): React.ReactElement {
  return (
    <div translate="no" className={cn("overflow-hidden rounded-xl border border-border bg-background font-mono text-[13px]", className)}>
      <div className="flex h-10 items-center gap-2.5 border-b border-border px-3.5 font-semibold" style={{ backgroundColor: `${color}26` }}>
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
        {name}
      </div>
      {columns.map((c) => (
        <div key={c.name} className="flex h-9 items-center gap-2.5 border-b border-border/60 px-3.5 last:border-0">
          {c.key === "primary" ? (
            <KeyRound className="size-3 shrink-0 text-warn" aria-hidden="true" />
          ) : (
            <Link2 className={cn("size-3 shrink-0", c.key === "foreign" ? "text-info" : "opacity-0")} aria-hidden="true" />
          )}
          <span className="flex-1 truncate">{c.name}</span>
          <span className="text-xs text-muted-foreground">{c.type}</span>
        </div>
      ))}
    </div>
  );
}
