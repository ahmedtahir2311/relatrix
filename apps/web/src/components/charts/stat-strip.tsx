import Link from "next/link";
import { cn } from "@/lib/utils";

export interface Stat {
  label: string;
  value: string;
  hint: string;
  href: string;
  /** Colors the hint when it reports a problem. */
  tone?: "warn" | "danger";
}

/** One row of figures; each links to the page it summarizes. */
export function StatStrip({ stats }: { stats: Stat[] }): React.ReactElement {
  return (
    // The 1px gaps show the border color, which draws the dividers at every breakpoint
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
      {stats.map((s) => (
        <li key={s.label} className="min-w-0 bg-panel">
          <Link href={s.href} className="block h-full p-4 -outline-offset-2! transition-colors hover:bg-panel-2 sm:p-5">
            <span className="block text-xs text-muted-foreground">{s.label}</span>
            <span className="mt-1.5 block truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{s.value}</span>
            <span
              className={cn(
                "mt-1 block text-xs text-muted-foreground",
                s.tone === "warn" && "text-warn",
                s.tone === "danger" && "text-danger",
              )}
            >
              {s.hint}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
