"use client";

import { Check, CircleAlert, Copy, Info, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ChangeRisk, SchemaChange, SchemaComparison } from "@relatrix/contracts";

const RISKS: Record<ChangeRisk, { label: string; icon: typeof Check; className: string }> = {
  safe: { label: "Safe", icon: Check, className: "text-success" },
  may_fail: { label: "Can be refused", icon: TriangleAlert, className: "text-warn" },
  loses_data: { label: "Deletes data", icon: CircleAlert, className: "text-danger" },
};

/** The differences by table, what is left alone, and the SQL. */
export function ComparisonView({ comparison }: { comparison: SchemaComparison }): React.ReactElement {
  const byTable = new Map<string, SchemaChange[]>();
  for (const c of comparison.changes) byTable.set(c.table, [...(byTable.get(c.table) ?? []), c]);

  const onCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(comparison.fullSql);
      toast.success("SQL copied");
    } catch {
      toast.error("Couldn’t copy the SQL", { description: "Allow clipboard access, or select the text and copy it." });
    }
  };

  return (
    <div className="space-y-4">
      {[...byTable].map(([table, changes]) => (
        <section key={table} aria-label={`Changes to ${table}`}>
          <h4 translate="no" className="mb-1.5 font-mono text-xs font-semibold">{table}</h4>
          <ul className="space-y-2 rounded-md border border-border bg-panel-2 p-3">
            {changes.map((c) => {
              const { label, icon: Icon, className } = RISKS[c.risk];
              return (
                <li key={`${c.column} ${c.summary}`} className="flex items-start gap-2 text-xs">
                  <Icon className={cn("mt-0.5 size-3.5 shrink-0", className)} role="img" aria-label={label} />
                  <span className="min-w-0">
                    <span className="block break-words">{c.summary}</span>
                    {c.warning && (
                      <span className={cn("block text-pretty", c.risk === "loses_data" ? "text-danger-soft" : "text-muted-foreground")}>{c.warning}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {comparison.notes.length > 0 && (
        <ul aria-label="Notes" className="space-y-1.5">
          {comparison.notes.map((note) => (
            <li key={note} className="flex items-start gap-2 text-xs text-pretty text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {note}
            </li>
          ))}
        </ul>
      )}

      {comparison.fullSql && (
        <details className="rounded-md border border-border bg-panel-2">
          <summary className="cursor-pointer px-3 py-2 text-xs font-medium">SQL for {comparison.dialect === "mysql" ? "MySQL" : "PostgreSQL"}</summary>
          <pre className="max-h-72 overflow-auto border-t border-border p-3 font-mono text-xs leading-5 text-muted-foreground">{comparison.fullSql}</pre>
          <div className="border-t border-border p-2">
            <Button variant="ghost" size="sm" onClick={() => void onCopy()}>
              <Copy aria-hidden="true" />
              Copy SQL
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
