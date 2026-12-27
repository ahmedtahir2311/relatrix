"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ORDERS_SQL, SAMPLES } from "../lib/sample-data";
import { money } from "../lib/shop";
import { Reveal } from "./reveal";

const { customers, orders } = SAMPLES[1];
const first = orders.slice(0, 5);

const OUTPUTS = [
  { name: "SQL", text: "INSERT statements for PostgreSQL or MySQL, in an order the database accepts.", file: "shop.sql" },
  { name: "CSV", text: "One file for each table, ready for a spreadsheet or a COPY.", file: "orders.csv" },
  { name: "JSON", text: "Every table in one file, for fixtures and mock APIs.", file: "shop.json" },
  { name: "A recipe", text: "One small file for your repository. It gives every teammate, and every CI run, the same rows.", file: "relatrix.json" },
  { name: "Your database", text: "Rows go straight into a connected database while you watch the progress.", file: "Into shop, on PostgreSQL" },
  { name: "A migration", text: "New tables as a file, or created for you. Tables you already have are changed in place, and keep their rows.", file: "shop_migration.sql" },
] as const;
type Output = (typeof OUTPUTS)[number];

/** The same shop, in whichever form is picked. */
export function Outputs(): React.ReactElement {
  const [active, setActive] = useState(0);
  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <Reveal>
        <h2 className="mk-display max-w-[13ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">
          Take it with you, <em>in any form</em>
        </h2>
      </Reveal>
      <div className="mt-12 grid gap-x-10 lg:grid-cols-12">
        <ul className="lg:col-span-6">
          {OUTPUTS.map((o, i) => (
            <li key={o.name} className={cn("mk-output", i === active && "is-active")}>
              <button
                type="button"
                aria-pressed={i === active}
                onClick={() => setActive(i)}
                onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                className="block w-full py-4 text-left lg:py-5"
              >
                <span className="mk-display mk-output-name block text-[clamp(1.9rem,3.2vw,3rem)]">{o.name}</span>
                <span className="mt-1.5 block max-w-[46ch] text-pretty text-muted-foreground lg:text-lg">{o.text}</span>
              </button>
              {/* On a phone the piece opens under its name */}
              <div className="mk-output-inline lg:hidden"><div><div className="pb-7"><Sheet output={o} /></div></div></div>
            </li>
          ))}
        </ul>
        <div className="max-lg:hidden lg:col-span-5 lg:col-start-8">
          <div className="sticky top-32">
            <div key={active} className="mk-output-sheet"><Sheet output={OUTPUTS[active]} /></div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Sheet({ output }: { output: Output }): React.ReactElement {
  return (
    <figure className="mk-card overflow-hidden rounded-[20px]!">
      <figcaption translate="no" className="border-b border-border px-5 py-3 font-mono text-[13px] text-muted-foreground">{output.file}</figcaption>
      <div className="p-5 text-[13px] lg:h-[312px]"><Piece name={output.name} /></div>
    </figure>
  );
}

function Piece({ name }: { name: Output["name"] }): React.ReactElement {
  switch (name) {
    case "SQL":
      return <Code>{`INSERT INTO "orders"\n  ("id", "customer_id", "total", …)\nVALUES\n${first.map(([c, t], i) => `  (${i + 1}, ${c}, ${money(t)}, …),`).join("\n")}\n  …`}</Code>;
    case "JSON":
      return <Code>{`{\n  "customers": [ … ],\n  "orders": [\n${first.slice(0, 2).map(([c, t], i) => `    {\n      "id": ${i + 1},\n      "customer_id": ${c},\n      "total": ${t}, …\n    },`).join("\n")}\n    …`}</Code>;
    case "A recipe":
      return <Code>{`{\n  "relatrix": 1,\n  "design": { "name": "shop", … },\n  "rows": {\n    "customers": ${customers.length},\n    "orders": ${orders.length}\n  },\n  "seed": 42,\n  "today": "2026-12-27", …\n}`}</Code>;
    case "A migration":
      return <Code>{ORDERS_SQL.postgresql}</Code>;
    case "CSV":
      return (
        <table className="w-full text-left font-mono tabular-nums">
          <thead className="text-muted-foreground"><tr>{["id", "customer_id", "total"].map((h) => <th key={h} className="border-b border-border pb-2.5 font-normal">{h}</th>)}</tr></thead>
          <tbody>{first.map(([c, t], i) => <tr key={i}><td className="border-b border-border/60 py-2.5">{i + 1}</td><td className="border-b border-border/60">{c}</td><td className="border-b border-border/60">{money(t)}</td></tr>)}</tbody>
        </table>
      );
    case "Your database":
      return (
        <ul className="space-y-6 pt-2">
          {([["customers", customers.length], ["orders", orders.length]] as const).map(([table, rows], i) => (
            <li key={table}>
              <div className="flex justify-between font-mono"><span translate="no">{table}</span><span className="text-muted-foreground tabular-nums">{rows} rows</span></div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-panel-3"><div className="mk-fill h-full rounded-full bg-primary" style={{ animationDelay: `${i * 380}ms` }} /></div>
            </li>
          ))}
          <li className="flex items-center gap-2 text-[15px]"><Check className="size-4 text-success" aria-hidden="true" />{customers.length + orders.length} rows inserted</li>
        </ul>
      );
  }
}

function Code({ children }: { children: string }): React.ReactElement {
  return <pre translate="no" className="overflow-hidden font-mono leading-[1.7] text-foreground/85">{children}</pre>;
}
