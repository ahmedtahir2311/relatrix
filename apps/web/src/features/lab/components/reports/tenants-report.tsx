"use client";

import { Check, CircleAlert, CircleSlash } from "lucide-react";
import { plural } from "@/lib/utils";
import { Part, Sql } from "./parts";
import type { TenantAction, TenantsReport } from "@relatrix/contracts";

export function TenantsReportView({ report }: { report: TenantsReport }): React.ReactElement {
  const tested = report.tables.filter((t) => t.path);
  const leaking = tested.filter((t) => t.leaks.length > 0);
  const fixes = report.tables.flatMap((t) => (t.fix ? [t.fix] : []));
  return (
    <div className="space-y-7">
      <Part title={leaking.length === 0 ? "No leaks found" : `${plural(leaking.length, "table")} of ${tested.length} let one tenant reach another’s rows`}>
        <ul className="divide-y divide-border/60 rounded-md border border-border bg-panel-2">
          {report.tables.map((t) => (
            <li key={t.name} className="flex items-start gap-2.5 px-3 py-2.5 text-xs">
              {!t.path ? (
                <CircleSlash className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" role="img" aria-label="Not tested" />
              ) : t.leaks.length > 0 || !t.ownRowsVisible ? (
                <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-danger" role="img" aria-label="Leaks" />
              ) : (
                <Check className="mt-0.5 size-3.5 shrink-0 text-success" role="img" aria-label="Safe" />
              )}
              <div className="min-w-0">
                <p translate="no" className="font-mono">{t.name}</p>
                {t.leaks.length > 0 && <p className="mt-0.5 text-danger-soft">A tenant can {describe(t.leaks)}.</p>}
                {!t.ownRowsVisible && <p className="mt-0.5 text-danger-soft">A tenant can’t see its own rows.</p>}
                <p className="mt-0.5 break-words text-muted-foreground">{t.path ?? "No link to the tenants"}</p>
              </div>
            </li>
          ))}
        </ul>
      </Part>
      {fixes.length > 0 && (
        <Part title="Rules that close them">
          <p className="text-xs text-pretty">
            {report.fixesWork ? "Tested: with these in place, nothing got through." : "With these in place, something still got through. Look at the policies with a person who knows them."} They replace the policies on these tables. The role your app uses must not own the tables: rules don’t apply to an owner.
          </p>
          <Sql sql={fixes.join("\n\n")} />
        </Part>
      )}
      {report.notes.length > 0 && (
        <Part title="Good to know">
          <ul className="space-y-1.5 text-xs text-pretty text-muted-foreground">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </Part>
      )}
    </div>
  );
}

/** "read and change another’s rows, and give its own to another" */
function describe(leaks: TenantAction[]): string {
  const others = leaks.filter((l) => l !== "give away");
  return [
    ...(others.length > 0 ? [`${list(others)} another’s rows`] : []),
    ...(leaks.includes("give away") ? ["move its own rows to another"] : []),
  ].join(", and ");
}

const list = (words: string[]): string => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]);
