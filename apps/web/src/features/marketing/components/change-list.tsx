"use client";

import { useState } from "react";
import { Check, CircleAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { CHANGES, type Risk } from "../lib/findings-data";

const RISKS: Record<Risk, { label: string; icon: typeof Check; color: string }> = {
  safe: { label: "Safe", icon: Check, color: "text-success" },
  may_fail: { label: "Can be refused", icon: TriangleAlert, color: "text-warn" },
  loses_data: { label: "Deletes data", icon: CircleAlert, color: "text-danger" },
};

/** A real comparison of an edited shop with the one before. Pick a change to see what it does. */
export function ChangeList(): React.ReactElement {
  const [active, setActive] = useState(4);
  const change = CHANGES[active];
  const { label, color } = RISKS[change.risk];
  return (
    <div className="mk-card grid overflow-hidden lg:grid-cols-[6fr_7fr]">
      <ul aria-label="Changes to make" className="p-3 sm:p-5">
        {CHANGES.map((c, i) => {
          const { icon: Icon, label: risk, color: tone } = RISKS[c.risk];
          return (
            <li key={c.summary}>
              <button type="button" aria-pressed={i === active} onClick={() => setActive(i)} className={cn("mk-press flex min-h-16 w-full items-center gap-4 rounded-2xl px-4 py-3 text-left", i === active ? "bg-panel-3" : "bg-transparent")}>
                <Icon role="img" aria-label={risk} className={cn("size-5 shrink-0", tone)} />
                <span>
                  <span className="block">{c.summary}</span>
                  <span translate="no" className="block font-mono text-[13px] text-muted-foreground">{c.table}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite" className="flex flex-col border-t border-border bg-background/50 p-6 sm:p-9 lg:border-t-0 lg:border-l">
        <div key={active} className="mk-value flex flex-1 flex-col">
          <p className={cn("font-serif text-[1.7rem] leading-tight", color)}>{label}</p>
          <p className="mt-2 min-h-14 max-w-[44ch] text-pretty text-muted-foreground">{change.warning ?? "Nothing in the rows can stop it, and nothing is lost."}</p>
          <pre translate="no" className="mt-6 flex-1 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap text-foreground/85 lg:min-h-44">{change.sql}</pre>
          {change.risk === "loses_data" && <p className="mt-4 text-sm text-pretty text-muted-foreground">Relatrix asks for a separate yes before it runs this one.</p>}
        </div>
      </div>
    </div>
  );
}
