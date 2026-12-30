"use client";

import { useEffect, useRef, useState } from "react";
import { useInView } from "motion/react";
import { useLessMotion } from "../lib/use-less-motion";
import { FIRST_ROWS, TERMINAL } from "../lib/findings-data";
import { Choice } from "./choice";
import { useStep } from "./held-feature";

const LINES = TERMINAL.flatMap(({ command, output }) => [{ text: command, typed: true }, ...output.map((text) => ({ text, typed: false }))]);
const PLACES = [{ value: 0, label: "You" }, { value: 1, label: "Teammate" }, { value: 2, label: "CI" }];
const PROMPTS = ["~/shop $", "sam@studio:~/shop $", "runner:/work/shop $"];

/** The command, wherever it runs: the prompt changes, the rows don't. */
export function RecipeRun(): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useLessMotion();
  const seen = useInView(ref, { once: true, amount: 0.4 });
  const [place, setPlace] = useState(0);
  const [shown, setShown] = useState(0);
  const step = useStep();
  const [reached, setReached] = useState<number | null>(null);
  if (step !== reached) {
    setReached(step);
    if (step !== null && step !== place) {
      setPlace(step);
      setShown(0);
    }
  }
  const lines = reduce ? LINES.length : shown;

  useEffect(() => {
    if (!seen || shown >= LINES.length) return;
    const timer = setTimeout(() => setShown((n) => n + 1), LINES[shown].typed ? 600 : 130);
    return () => clearTimeout(timer);
  }, [seen, shown]);

  return (
    <div ref={ref} className="mk-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b border-border px-6 py-4 sm:px-8">
        <Choice legend="Where it runs" options={PLACES} value={place} onChange={(p) => { setPlace(p); setShown(0); }} />
        <p className="text-sm text-muted-foreground">The same file, the same rows</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[7fr_6fr]">
        <pre translate="no" tabIndex={0} aria-label="What the relatrix command prints" className="min-h-[300px] overflow-x-auto bg-background p-6 font-mono text-[13px] leading-7 sm:p-8">
          {LINES.map((l, i) => (
            // Kept in the page while hidden, so that nothing jumps and search engines see it
            <span key={i} className={i < lines ? "block" : "invisible block"}>
              {l.typed && <span className="text-brand">{PROMPTS[place]} </span>}
              <span className={l.typed ? "" : "text-muted-foreground"}>{l.text}</span>
            </span>
          ))}
        </pre>
        <div className="border-t border-border px-4 py-6 sm:p-8 lg:border-t-0 lg:border-l">
          <p translate="no" className="font-mono text-[13px] text-muted-foreground">customers</p>
          <table className="mt-3 w-full text-left">
            <tbody>{FIRST_ROWS.map(([id, name, city]) => <tr key={id} className="max-sm:text-sm"><td className="border-t border-border/70 py-3 pr-4 text-muted-foreground tabular-nums">{id}</td><td className="border-t border-border/70 pr-4">{name}</td><td className="border-t border-border/70 text-muted-foreground">{city}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
