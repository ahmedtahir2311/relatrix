"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACTIONS, TENANTS } from "../lib/findings-data";
import { Choice } from "./choice";
import { useStep } from "./held-feature";

const OPTIONS = [{ value: 0, label: "As it was" }, { value: 1, label: "With the fix" }];
const LABELS: Record<(typeof ACTIONS)[number], string> = { read: "Read", add: "Add", change: "Change", delete: "Delete", "give away": "Move" };

/** What one customer of an app could do with the rows of another, before and after. */
export function TenantWall(): React.ReactElement {
  const [fixed, setFixed] = useState(0);
  const step = useStep();
  const [reached, setReached] = useState<number | null>(null);
  if (step !== reached) {
    setReached(step);
    if (step !== null) setFixed(step);
  }
  const leaks = fixed ? 0 : TENANTS.reduce((n, t) => n + t.leaks.length, 0);
  return (
    <div className="mk-card px-4 py-6 sm:p-9">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p aria-live="polite" className={cn("text-lg", leaks > 0 ? "text-danger-soft" : "text-success")}>{leaks > 0 ? `${leaks} ways into another customer’s rows` : "No way in"}</p>
        <Choice legend="Rules in the database" options={OPTIONS} value={fixed} onChange={setFixed} />
      </div>
      <div className="mt-7">
        <table className="w-full table-fixed text-left">
          <thead>
            <tr className="text-sm text-muted-foreground">
              <th className="w-[36%] pb-3 font-normal">Table</th>
              {ACTIONS.map((a) => <th key={a} className="pb-3 text-center text-[11px] font-normal sm:text-sm">{LABELS[a]}</th>)}
            </tr>
          </thead>
          <tbody>
            {TENANTS.map((t, row) => (
              <tr key={t.table} className="border-t border-border">
                <th scope="row" className="py-3.5 pr-2 font-normal">
                  <span translate="no" className="block font-mono text-[13px] sm:text-sm">{t.table}</span>
                  <span className="hidden text-[13px] text-muted-foreground sm:block">{t.path}</span>
                </th>
                {ACTIONS.map((a, col) => {
                  const leaking = !fixed && t.leaks.includes(a);
                  const Icon = leaking ? X : Check;
                  return (
                    <td key={a} className="text-center">
                      <span className={cn("mk-cell inline-grid size-8 place-items-center rounded-full", leaking ? "bg-danger/20 text-danger-soft" : "bg-success/15 text-success")} style={{ transitionDelay: `${(row + col) * 28}ms` }}>
                        <Icon className="size-4" role="img" aria-label={leaking ? "Gets through" : "Stopped"} />
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
