"use client";

import { useState } from "react";
import { CODE } from "../lib/findings-data";
import { Choice } from "./choice";

const OPTIONS = [{ value: "prisma", label: "Prisma" }, { value: "drizzle", label: "Drizzle" }] as const;

/** Types for the same tables, as the two tools want them. */
export function CodeFiles(): React.ReactElement {
  const [tool, setTool] = useState<keyof typeof CODE>("prisma");
  return (
    <div className="mk-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4">
        <Choice legend="Tool" options={OPTIONS} value={tool} onChange={setTool} />
        <p translate="no" className="font-mono text-[13px] text-muted-foreground">{CODE[tool].file}</p>
      </div>
      <pre key={tool} translate="no" tabIndex={0} aria-label={`The orders table for ${tool === "prisma" ? "Prisma" : "Drizzle"}`} className="mk-value min-h-[330px] overflow-x-auto p-6 font-mono text-[13px] leading-7 text-foreground/85">{CODE[tool].text}</pre>
    </div>
  );
}
