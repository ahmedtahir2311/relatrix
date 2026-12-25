"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

interface Props extends Omit<React.ComponentProps<typeof Input>, "type" | "value" | "onChange" | "onBlur" | "min" | "max"> {
  value: number;
  min: number;
  max: number;
  /** Called on blur or Enter, with a whole number inside the range, only when it changed. */
  onCommit: (value: number) => void;
}

/** Number field that can be cleared while typing; it saves once, when you leave it. */
export function NumberInput({ value, min, max, onCommit, ...props }: Props): React.ReactElement {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (): void => {
    if (draft === null) return;
    const parsed = Math.trunc(Number(draft));
    setDraft(null);
    if (draft.trim() === "" || !Number.isFinite(parsed)) return;
    const next = Math.min(Math.max(parsed, min), max);
    if (next !== value) onCommit(next);
  };

  return (
    <Input
      {...props}
      type="number"
      inputMode="numeric"
      autoComplete="off"
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        props.onKeyDown?.(e);
      }}
    />
  );
}
