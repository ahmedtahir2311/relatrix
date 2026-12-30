"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const LIMITS = [
  { id: "propose", label: "Propose changes" },
  { id: "generate", label: "Generate data" },
  { id: "fill", label: "Fill the test database" },
] as const;
type Limit = (typeof LIMITS)[number]["id"];

const TOOLS: Array<{ name: string; does: string; needs?: Limit }> = [
  { name: "list_schemas", does: "See the designs you picked" },
  { name: "get_schema", does: "Read the tables, columns and links of one" },
  { name: "propose_change", does: "Ask you to accept a change", needs: "propose" },
  { name: "generate_data", does: "Make rows for a design, as a file", needs: "generate" },
  { name: "get_generation", does: "Ask whether the rows are ready", needs: "generate" },
  { name: "list_databases", does: "See the databases you allowed", needs: "fill" },
];

/** Switches of an access key, and what an assistant that holds it is offered. */
export function KeyLimits(): React.ReactElement {
  const [on, setOn] = useState<Record<Limit, boolean>>({ propose: true, generate: false, fill: false });
  // A database can only be filled by a key that makes data
  const flip = (id: Limit): void => setOn((was) => {
    const now = { ...was, [id]: !was[id] };
    if (id === "fill" && now.fill) now.generate = true;
    if (id === "generate" && !now.generate) now.fill = false;
    return now;
  });
  const offered = TOOLS.filter((t) => !t.needs || on[t.needs]).length;
  return (
    <div className="mk-card grid overflow-hidden lg:grid-cols-[5fr_7fr]">
      <div className="p-6 sm:p-9">
        <p className="font-serif text-[1.7rem] leading-tight">What this key allows</p>
        <p className="mt-2 text-muted-foreground">Reading the designs you pick is always part of it.</p>
        <ul className="mt-7">
          {LIMITS.map((l) => (
            <li key={l.id} className="border-t border-border">
              <button type="button" role="switch" aria-checked={on[l.id]} onClick={() => flip(l.id)} className="flex min-h-15 w-full items-center justify-between gap-4 text-left text-lg">
                {l.label}
                <span aria-hidden="true" className="mk-switch" />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-t border-border bg-background/50 p-6 sm:p-9 lg:border-t-0 lg:border-l">
        <p aria-live="polite" className="text-muted-foreground">The assistant is offered {offered} of {TOOLS.length} tools</p>
        <ul className="mt-4">
          {TOOLS.map((t) => {
            const open = !t.needs || on[t.needs];
            return (
              <li key={t.name} className={cn("mk-tool grid gap-x-6 border-t border-border py-3.5 sm:grid-cols-[13rem_1fr]", !open && "is-off")}>
                <span translate="no" className="font-mono text-sm leading-7">{t.name}</span>
                <span className="text-muted-foreground">{open ? t.does : "Not offered"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
