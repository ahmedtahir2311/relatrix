"use client";

import { useState, type CSSProperties } from "react";
import { SCHEMA_TEMPLATES, templateModules, type SchemaTemplate } from "@relatrix/contracts";
import { cn } from "@/lib/utils";
import { EXAMPLES, type ExampleTable } from "../lib/examples-data";
import { Reveal } from "./reveal";

const NAMES = Object.keys(EXAMPLES) as SchemaTemplate[];
const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#8b5cf6", "#06b6d4", "#ec4899"];
const FIRST: Record<SchemaTemplate, string> = { erp: "purchase_orders", crm: "customers", wms: "inventory_balances", saas: "invoices" };
/** What the generator keeps true in each. */
const AGREES: Record<SchemaTemplate, string[]> = {
  erp: ["A purchase order only has products that its vendor sells", "A bill goes to the vendor of its order", "Every journal line has a debit and a credit"],
  crm: ["What a customer is worth is the sum of their orders", "Orders go to an address of the same customer", "Points are the sum of what was earned and spent"],
  wms: ["Stock is the sum of its movements", "A balance and its lot are of the same product", "You only pick what is on the order"],
  saas: ["An invoice and its subscription have the same tenant", "Each invoice is the sum of its lines, plus tax", "The free plan costs nothing"],
};

// The drawing, in percent of its width and in rows of this height
const ROW = 92;
const NODE = 44;

export function Examples(): React.ReactElement {
  const [name, setName] = useState<SchemaTemplate>("erp");
  const [table, setTable] = useState(FIRST.erp);
  const { tables, links } = EXAMPLES[name];
  const shown = tables.find((t) => t.name === table)!;

  const columns = Math.max(...tables.map((t) => t.x)) + 1;
  const height = (Math.max(...tables.map((t) => t.y)) + 1) * ROW;
  const width = columns > 3 ? 21 : 26;
  const left = (t: ExampleTable): number => (columns === 1 ? 0 : (t.x / (columns - 1)) * (100 - width));
  const middle = (t: ExampleTable): number => t.y * ROW + (t.x % 2) * 24 + NODE / 2;

  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <div role="group" aria-label="Example" className="flex flex-wrap gap-2">
        {NAMES.map((n) => (
          <button key={n} type="button" aria-pressed={n === name} onClick={() => { setName(n); setTable(FIRST[n]); }} className="mk-chip">{SCHEMA_TEMPLATES[n].name}</button>
        ))}
      </div>

      <p className="mt-6 max-w-[60ch] text-lg text-pretty text-muted-foreground">
        {SCHEMA_TEMPLATES[name].description}. {templateModules(name).reduce((n, m) => n + m.tables.length, 0)} tables in all; these are {tables.length} of them.
      </p>

      <div key={name} className="mt-10">
        <div role="group" aria-label={`Tables of ${SCHEMA_TEMPLATES[name].name}`} className="relative max-sm:hidden" style={{ height: height + 10 }}>
          <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" fill="none" aria-hidden="true" className="mk-example-links absolute inset-0 h-full w-full overflow-visible" style={{ height }}>
            {links.map(([child, parent]) => {
              const [from, to] = [tables.find((t) => t.name === parent)!, tables.find((t) => t.name === child)!];
              const [x1, y1, x2, y2] = [left(from) + width, middle(from), left(to), middle(to)];
              const bend = Math.max(4, (x2 - x1) / 2);
              return <path key={`${child} ${parent}`} d={`M${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`} vectorEffect="non-scaling-stroke" strokeWidth={child === table || parent === table ? 2 : 1.4} className="mk-example-link" data-on={child === table || parent === table || undefined} />;
            })}
          </svg>
          {tables.map((t, i) => (
            <button key={t.name} type="button" aria-pressed={t.name === table} onClick={() => setTable(t.name)} translate="no" className={cn("mk-example-node mk-enter absolute flex items-center gap-2.5 overflow-hidden rounded-xl border px-3.5 font-mono text-[13px]", t.name === table ? "border-foreground/70 bg-panel-3" : "border-border bg-panel")} style={{ left: `${left(t)}%`, width: `${width}%`, height: NODE, top: middle(t) - NODE / 2, "--after": `${i * 60}ms` } as CSSProperties}>
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
              <span className="truncate">{t.name}</span>
            </button>
          ))}
        </div>
        {/* A phone has no room for the drawing */}
        <div role="group" aria-label={`Tables of ${SCHEMA_TEMPLATES[name].name}, as a list`} className="flex flex-wrap gap-2 sm:hidden">
          {tables.map((t) => <button key={t.name} type="button" aria-pressed={t.name === table} onClick={() => setTable(t.name)} translate="no" className="mk-chip font-mono text-[13px]!">{t.name}</button>)}
        </div>

        <div className="mk-card mt-8 overflow-hidden">
          <div tabIndex={0} role="region" aria-label={`Rows of ${table}`} className="overflow-x-auto px-6 py-5 sm:px-8 sm:py-6">
            <table key={table} className="mk-value w-full text-left whitespace-nowrap tabular-nums">
              <thead><tr>{shown.columns.map((c) => <th key={c} translate="no" className="pr-8 pb-4 font-mono text-[13px] font-normal text-muted-foreground">{c}</th>)}</tr></thead>
              <tbody>
                {shown.rows.map((r, i) => <tr key={i}>{r.map((v, n) => <td key={shown.columns[n]} className="border-t border-border/70 py-3 pr-8">{v || <span className="text-muted-foreground">empty</span>}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        </div>
        <ul className="mt-8 grid gap-x-10 gap-y-3 sm:grid-cols-3" aria-label="What always holds">
          {AGREES[name].map((a, i) => <li key={a} className="border-t border-border pt-4 text-lg text-pretty"><Reveal order={i}>{a}</Reveal></li>)}
        </ul>
      </div>
    </section>
  );
}
