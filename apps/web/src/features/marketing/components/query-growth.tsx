"use client";

import { useState } from "react";
import { INDEX, QUERIES, QUERY_SIZES } from "../lib/findings-data";
import { Choice } from "./choice";
import { useStep } from "./held-feature";

const OPTIONS = QUERY_SIZES.map((s, i) => ({ value: i, label: `${s.scale}×` }));
const slowest = Math.max(...QUERIES.flatMap((q) => q.ms));

/** Three queries on more and more rows, and the index that saves one of them. */
export function QueryGrowth(): React.ReactElement {
  const [size, setSize] = useState(2);
  const [indexed, setIndexed] = useState(false);
  // While the page is held, scrolling adds the rows, and then the index
  const step = useStep();
  const [reached, setReached] = useState<number | null>(null);
  if (step !== reached) {
    setReached(step);
    if (step !== null) {
      setSize(Math.min(step, QUERY_SIZES.length - 1));
      setIndexed(step >= QUERY_SIZES.length);
    }
  }
  // It was only measured where it matters: on the most rows
  const withIndex = indexed && size === QUERY_SIZES.length - 1;
  return (
    <div className="mk-card p-6 sm:p-9">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p className="text-muted-foreground tabular-nums" aria-live="polite">On {QUERY_SIZES[size].rows.toLocaleString("en")} rows</p>
        <Choice legend="Size of the data" options={OPTIONS} value={size} onChange={setSize} />
      </div>
      <ul className="mt-8 space-y-9">
        {QUERIES.map((q) => {
          const ms = withIndex && q.withIndex ? q.withIndex : q.ms[size];
          return (
            <li key={q.asks} className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 lg:grid-cols-[5fr_7fr] lg:items-center">
              <div className="min-w-0">
                <h3 className="text-lg">{q.asks}</h3>
                <pre translate="no" className="mt-2 overflow-x-auto font-mono text-[12.5px] leading-5 text-muted-foreground">{q.sql}</pre>
              </div>
              <div className="flex items-center gap-5">
                <div className="h-3 flex-1 rounded-full bg-panel-3" aria-hidden="true">
                  <div className="mk-grow h-full rounded-full bg-primary" style={{ transform: `scaleX(${Math.max(ms / slowest, 0.006)})` }} />
                </div>
                <span className="w-20 text-right font-mono tabular-nums">{ms} ms</span>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 border-t border-border pt-7 lg:grid-cols-[5fr_7fr] lg:items-center">
        <pre translate="no" className="overflow-x-auto font-mono text-[13px] leading-6 text-foreground/85">{INDEX.sql}</pre>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="button" aria-pressed={withIndex} onClick={() => { setIndexed(!withIndex); setSize(QUERY_SIZES.length - 1); }} className="mk-press h-11 rounded-full bg-panel-3 px-5 text-[15px] font-medium">
            {withIndex ? "Take the index away" : "Add this index"}
          </button>
          <p className="max-w-[38ch] text-sm text-pretty text-muted-foreground">Relatrix tried several and kept this one. It takes {INDEX.size} on disk.</p>
        </div>
      </div>
    </div>
  );
}
