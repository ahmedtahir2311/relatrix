"use client";

import { useState } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface Props {
  label: string;
  value: string;
  onCommit: (value: string) => void;
  /** Tables and columns become SQL names; a display name can be anything. */
  identifier?: boolean;
}

function problemWith(name: string, identifier: boolean): string | null {
  if (!name) return "Enter a name.";
  if (identifier && !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    return "Use letters, digits, and underscores, and don’t start with a digit.";
  }
  return null;
}

/** Saves once, on blur or Enter. Escape restores the saved name. */
export function NameInput({ label, value, onCommit, identifier = false }: Props): React.ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const commit = (): void => {
    if (draft === null) return;
    const next = draft.trim();
    const problem = problemWith(next, identifier);
    setError(problem);
    if (problem) return;
    setDraft(null);
    if (next !== value) onCommit(next);
  };

  return (
    <Field label={label} error={error}>
      <Input
        value={draft ?? value}
        onChange={(e) => { setDraft(e.target.value); setError(null); }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") { setDraft(null); setError(null); }
        }}
        autoComplete="off"
        spellCheck={!identifier}
        className={identifier ? "font-mono" : undefined}
      />
    </Field>
  );
}
