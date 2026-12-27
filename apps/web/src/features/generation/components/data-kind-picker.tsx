"use client";

import { cn } from "@/lib/utils";
import type { Recipe } from "@relatrix/contracts";

export type DataKind = "realistic" | "facts" | "difficult" | "plain";

const KINDS: Array<{ id: DataKind; label: string; desc: string }> = [
  { id: "realistic", label: "Realistic", desc: "Dates in order, totals that add up, a few customers with most of the orders" },
  { id: "facts", label: "With an answer key", desc: "You say what is true, and get the numbers to check a report against" },
  { id: "difficult", label: "Difficult", desc: "Some rows hold values that break things: emoji, leap days, limits" },
  { id: "plain", label: "Plain", desc: "Every value on its own" },
];

export function kindOf(recipe: Pick<Recipe, "facts" | "difficult" | "realistic"> | undefined): DataKind {
  if (!recipe) return "realistic";
  if (recipe.facts.length > 0) return "facts";
  if (recipe.difficult > 0) return "difficult";
  return recipe.realistic ? "realistic" : "plain";
}

export function DataKindPicker({ value, onChange }: { value: DataKind; onChange: (kind: DataKind) => void }): React.ReactElement {
  return (
    <div role="group" aria-label="Kind of data" className="grid grid-cols-2 gap-2">
      {KINDS.map((k) => (
        <button
          key={k.id}
          type="button"
          aria-pressed={value === k.id}
          onClick={() => onChange(k.id)}
          className={cn(
            "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition-colors",
            value === k.id ? "border-primary bg-primary/10" : "border-border bg-panel-2 hover:bg-panel-3",
          )}
        >
          <span className="text-xs font-medium">{k.label}</span>
          <span className="text-xs text-pretty text-muted-foreground">{k.desc}</span>
        </button>
      ))}
    </div>
  );
}
