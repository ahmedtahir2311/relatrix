"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/** An on/off setting with its label and what it does. */
export function Switch({ label, hint, checked, onChange }: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}): React.ReactElement {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-[13px] font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150",
          checked ? "bg-primary" : "bg-panel-3 ring-1 ring-border ring-inset",
        )}
      >
        <span className={cn("size-4 rounded-full bg-white transition-transform duration-150", checked && "translate-x-4")} />
      </button>
    </div>
  );
}
