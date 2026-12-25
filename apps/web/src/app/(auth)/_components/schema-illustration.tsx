import { KeyRound, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Column {
  name: string;
  type: string;
  key?: "primary" | "foreign";
}

const USERS: Column[] = [
  { name: "id", type: "UUID", key: "primary" },
  { name: "email", type: "VARCHAR" },
  { name: "created_at", type: "TIMESTAMP" },
];

const ORDERS: Column[] = [
  { name: "id", type: "UUID", key: "primary" },
  { name: "user_id", type: "UUID", key: "foreign" },
  { name: "total", type: "DECIMAL" },
];

/** What the product makes: two tables joined by a foreign key, drawn like the editor draws them. */
export function SchemaIllustration(): React.ReactElement {
  return (
    <div aria-hidden="true" className="relative h-60 w-full max-w-[520px] select-none">
      <svg viewBox="0 0 520 240" className="absolute inset-0 size-full" fill="none" preserveAspectRatio="xMinYMin meet">
        <path d="M210 58 C 265 58, 240 163, 290 163" stroke="var(--primary)" strokeWidth="2" />
        <circle cx="210" cy="58" r="4" fill="var(--primary)" />
        <circle cx="290" cy="163" r="4" fill="var(--primary)" />
      </svg>
      <TableCard name="users" color="#6366f1" columns={USERS} className="top-0 left-0" />
      <TableCard name="orders" color="#22c55e" columns={ORDERS} className="top-[70px] left-[55.8%]" />
    </div>
  );
}

function TableCard({ name, color, columns, className }: {
  name: string;
  color: string;
  columns: Column[];
  className: string;
}): React.ReactElement {
  return (
    <div className={cn("absolute w-[40.4%] overflow-hidden rounded-lg border border-border bg-background font-mono text-xs shadow-xl", className)}>
      <div className="flex h-10 items-center gap-2 border-b border-border px-3 font-semibold" style={{ backgroundColor: `${color}22` }}>
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
        {name}
      </div>
      {columns.map((c) => (
        <div key={c.name} className="flex h-9 items-center gap-2 border-b border-border/60 px-3 last:border-0">
          {c.key === "primary" ? (
            <KeyRound className="size-3 shrink-0 text-warn" />
          ) : (
            <Link2 className={cn("size-3 shrink-0", c.key === "foreign" ? "text-info" : "opacity-0")} />
          )}
          <span className="flex-1 truncate">{c.name}</span>
          <span className="hidden text-[11px] text-muted-foreground xl:inline">{c.type}</span>
        </div>
      ))}
    </div>
  );
}
