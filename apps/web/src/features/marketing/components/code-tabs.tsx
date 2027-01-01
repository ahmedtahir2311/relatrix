"use client";

import { useState } from "react";

/** The same thing in several forms, one at a time. */
export function CodeTabs({ label, items }: { label: string; items: Array<{ name: string; file: string; text: string }> }): React.ReactElement {
  const [active, setActive] = useState(0);
  const { name, file, text } = items[active];
  // As tall as the longest, up to a limit, so that nothing below moves
  const lines = Math.max(...items.map((item) => item.text.split("\n").length));
  return (
    <div className="mk-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b border-border px-5 py-4 sm:px-6">
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
          {items.map((item, i) => <button key={item.name} type="button" aria-pressed={i === active} onClick={() => setActive(i)} className="mk-chip">{item.name}</button>)}
        </div>
        <p translate="no" className="font-mono text-[13px] text-muted-foreground">{file}</p>
      </div>
      <pre key={active} translate="no" tabIndex={0} aria-label={`${name}: ${file}`} style={{ height: Math.min(500, lines * 28 + 72) }} className="mk-value overflow-auto p-6 font-mono text-[13px] leading-7 text-foreground/85 -outline-offset-4!">{text}</pre>
    </div>
  );
}
