"use client";

import { useState } from "react";
import { RotateCw } from "lucide-react";
import type { DbDialect } from "@relatrix/contracts";
import { cn } from "@/lib/utils";
import { ORDERS_SQL } from "../lib/sample-data";
import { ORDERS } from "../lib/shop";
import { Choice } from "./choice";
import { TablePlate } from "./table-plate";

const DIALECTS: ReadonlyArray<{ value: DbDialect; label: string }> = [
  { value: "postgresql", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL" },
];

/** The table on the front, the SQL that creates it on the back. */
export function FlipCard(): React.ReactElement {
  const [back, setBack] = useState(false);
  const [dialect, setDialect] = useState<DbDialect>("postgresql");

  return (
    <div className="mk-flip h-full">
      <div className={cn("mk-flip-inner", back && "is-back")}>
        <div className="mk-face mk-card flex flex-col p-6 sm:p-9" inert={back} aria-hidden={back}>
          <h3 className="mk-display text-[clamp(1.6rem,2.3vw,2.1rem)]">Every table has SQL on the back</h3>
          <div className="my-8 grid flex-1 place-items-center">
            <TablePlate name="orders" color="#22c55e" columns={ORDERS} className="w-full max-w-[320px] shadow-xl" />
          </div>
          <FlipButton onClick={() => setBack(true)}>Turn it over</FlipButton>
        </div>
        <div className="mk-face mk-face-back mk-card flex flex-col p-6 sm:p-9" inert={!back} aria-hidden={!back}>
          <Choice legend="Database" options={DIALECTS} value={dialect} onChange={setDialect} />
          <pre
            translate="no"
            tabIndex={0}
            aria-label="SQL for the orders table"
            className="my-6 flex-1 overflow-auto rounded-2xl bg-background p-4 font-mono text-[12.5px] leading-6 sm:p-5"
          >
            {ORDERS_SQL[dialect]}
          </pre>
          <FlipButton onClick={() => setBack(false)}>Back to the drawing</FlipButton>
        </div>
      </div>
    </div>
  );
}

function FlipButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mk-press inline-flex h-11 items-center gap-2.5 self-start rounded-full bg-panel-3 px-5 text-[15px] font-medium"
    >
      <RotateCw className="size-4" aria-hidden="true" />
      {children}
    </button>
  );
}
