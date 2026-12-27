"use client";

import { useState } from "react";
import { Check, Copy, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SideDrawer } from "@/components/ui/side-drawer";
import { copyText } from "@/lib/copy-text";
import { applySuggestion, type Schema, type Suggestion } from "@relatrix/contracts";
import { useSuggestions } from "../hooks/use-assistant";
import { AiGate } from "./ai-gate";

interface Props {
  schema: Schema;
  open: boolean;
  onClose: () => void;
  /** Saves the schema with a suggestion in it. Rejects when that failed, after telling the user. */
  onApply: (schema: Schema) => Promise<unknown>;
}

/** What an AI finds missing in the design. Each thing is added only when the user says so. */
export function SuggestDrawer({ schema, open, onClose, onApply }: Props): React.ReactElement {
  const ask = useSuggestions(schema.id);
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const suggestions = ask.data?.suggestions ?? [];
  const waiting = suggestions.filter((s) => s.change.kind !== "index" && !added.has(s.id));

  const onAsk = (): void => {
    setAdded(new Set());
    ask.mutate();
  };

  /** One save for all of them, so one undo takes them back. */
  const add = async (chosen: Suggestion[]): Promise<void> => {
    let next = schema;
    const done: string[] = [];
    for (const s of chosen) {
      const result = applySuggestion(next, s.change);
      if (!result) continue;
      next = result;
      done.push(s.id);
    }
    if (done.length === 0) {
      toast.info("The design has changed, so this no longer fits");
      return;
    }
    setSaving(true);
    try {
      await onApply(next);
      setAdded((before) => new Set([...before, ...done]));
    } catch {
      // onApply has told the user
    } finally {
      setSaving(false);
    }
  };

  return (
    <SideDrawer title="Suggestions" open={open} onClose={onClose}>
      {/* Asks for the user’s AI service only once the drawer is wanted */}
      {(open || ask.status !== "idle") && <AiGate need="An AI service can look for what your design is missing." sends="The names and types of your tables and columns are sent, never any rows.">
        <p className="text-[13px] text-pretty text-muted-foreground">
          Looks for missing tables, keys and indexes, and for columns that need better fake data. Nothing changes until you add it.
        </p>
        <Button className="mt-3 w-full" variant={ask.data ? "outline" : "default"} disabled={ask.isPending || schema.tables.length === 0} onClick={onAsk}>
          <Sparkles aria-hidden="true" />{ask.isPending ? "Looking…" : ask.data ? "Look again" : "Look for improvements"}
        </Button>
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {schema.tables.length === 0 ? "Add a table first." : ask.isPending ? "This can take a minute or two." : ask.data && suggestions.length === 0 ? "Nothing to add. The design looks complete." : null}
        </p>
        {ask.isError && <p role="alert" className="mt-2 text-[13px] text-pretty text-danger">{(ask.error as { message?: string }).message ?? "That didn’t work. Try again."}</p>}

        {!ask.isPending && suggestions.length > 0 && (
          <>
            {waiting.length > 1 && (
              <Button size="sm" variant="secondary" className="mt-4" disabled={saving} onClick={() => void add(waiting)}>Add all {waiting.length}</Button>
            )}
            <ul className="mt-3 space-y-3">
              {suggestions.map((s) => (
                <Item key={s.id} suggestion={s} added={added.has(s.id)} saving={saving} onAdd={() => void add([s])} />
              ))}
            </ul>
          </>
        )}
      </AiGate>}
    </SideDrawer>
  );
}

function Item({ suggestion: { title, reason, change }, added, saving, onAdd }: { suggestion: Suggestion; added: boolean; saving: boolean; onAdd: () => void }): React.ReactElement {
  return (
    <li className="rounded-md border border-border bg-panel-2 p-3">
      <h3 className="text-[13px] font-medium break-words">{title}</h3>
      <p className="mt-1 text-xs text-pretty text-muted-foreground">{reason}</p>
      {change.kind === "table" && <Names names={change.table.columns.map((c) => c.name)} />}
      {change.kind === "fake_data" && <Names names={change.provider.startsWith("list:") ? change.provider.slice(5).split(",") : [change.provider]} />}
      {change.kind === "index" ? (
        <>
          <pre translate="no" className="mt-2 overflow-x-auto rounded bg-background p-2 font-mono text-xs">{change.sql}</pre>
          <p className="mt-2 text-xs text-pretty text-muted-foreground">A design can’t hold indexes, so run this in your database. Try it in the Lab first.</p>
          <Button size="sm" variant="outline" className="mt-2" aria-label={`Copy SQL: ${title}`} onClick={() => void copyText(change.sql).then((copied) => copied && toast.success("SQL copied"))}>
            <Copy aria-hidden="true" />Copy SQL
          </Button>
        </>
      ) : added ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-success"><Check className="size-3.5" aria-hidden="true" />Added</p>
      ) : (
        <Button size="sm" variant="outline" className="mt-2" disabled={saving} aria-label={`Add: ${title}`} onClick={onAdd}>
          <Plus aria-hidden="true" />Add
        </Button>
      )}
    </li>
  );
}

function Names({ names }: { names: string[] }): React.ReactElement {
  return <p translate="no" className="mt-1.5 font-mono text-xs break-words">{names.join(", ")}</p>;
}
