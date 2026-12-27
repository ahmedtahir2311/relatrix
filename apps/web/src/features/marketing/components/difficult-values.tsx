"use client";

import { useState } from "react";
import { DIFFICULT } from "../lib/findings-data";

/** The same small card with one awkward name after another. */
export function DifficultValues(): React.ReactElement {
  const [index, setIndex] = useState(0);
  const { value, test } = DIFFICULT[index];
  return (
    <div className="mk-card grid gap-x-10 gap-y-8 p-6 sm:p-9 lg:grid-cols-2 lg:items-center">
      <div>
        <p className="text-muted-foreground">Give this customer another name:</p>
        <div role="group" aria-label="Difficult names" className="mt-5 flex flex-wrap gap-2">
          {DIFFICULT.map((d, i) => <button key={d.label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)} className="mk-chip">{d.label}</button>)}
        </div>
        <p aria-live="polite" className="mt-6 min-h-12 max-w-[40ch] text-pretty text-muted-foreground">Tests: {test.charAt(0).toLowerCase() + test.slice(1)}.</p>
      </div>
      {/* A card as people build them when every name they try is Ada Lovelace */}
      <div className="flex min-h-52 items-center justify-center overflow-hidden rounded-2xl bg-background p-6">
        <div className="w-full max-w-[300px] min-w-0 rounded-xl border border-border bg-panel-2 p-5">
          <div className="flex items-center gap-3.5">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-strong text-lg text-white">{[...value][0] ?? ""}</span>
            <div key={index} className="mk-value">
              <p className="font-medium whitespace-nowrap">Hello, <bdi>{value}</bdi>!</p>
              <p className="text-sm text-muted-foreground">2 orders on their way</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
