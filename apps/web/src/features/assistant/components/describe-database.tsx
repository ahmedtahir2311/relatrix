"use client";

import { useState } from "react";
import { KeyRound, Link2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { plural } from "@/lib/utils";
import { draftSchemaSchema, type DesignRequest, type SchemaDraft } from "@relatrix/contracts";
import { useDraftSchema } from "../hooks/use-assistant";
import { AiGate } from "./ai-gate";

interface Props {
  draft: SchemaDraft | null;
  /** A new draft, or the same one with a table taken out. */
  onDraft: (draft: SchemaDraft) => void;
}

/** A description in, tables out. Nothing is saved here: the form around it does that. */
export function DescribeDatabase({ draft, onDraft }: Props): React.ReactElement {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ask = useDraftSchema();

  const onAsk = async (): Promise<void> => {
    const parsed = draftSchemaSchema.safeParse({ description: text });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError(null);
    try {
      onDraft(await ask.mutateAsync(parsed.data.description));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <AiGate need="An AI service can draft the tables from a sentence or two." sends="Only this description is sent.">
      <Field label="What should it keep track of?" error={error}>
        <Textarea
          value={text}
          rows={4}
          maxLength={2000}
          disabled={ask.isPending}
          placeholder="A gym with members, classes and trainers. Members book classes and pay every month."
          onChange={(e) => { setText(e.target.value); setError(null); }}
        />
      </Field>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant={draft ? "outline" : "default"} disabled={ask.isPending} onClick={() => void onAsk()}>
          <Sparkles aria-hidden="true" />{ask.isPending ? "Drafting…" : draft ? "Draft again" : "Draft the tables"}
        </Button>
        <p role="status" className="text-xs text-muted-foreground">{ask.isPending && "This can take a minute or two."}</p>
      </div>
      {draft && !ask.isPending && <DraftPreview draft={draft} onDraft={onDraft} />}
    </AiGate>
  );
}

function DraftPreview({ draft, onDraft }: { draft: SchemaDraft; onDraft: (draft: SchemaDraft) => void }): React.ReactElement {
  const { tables, relationships } = draft.design;
  const nameOf = new Map(tables.map((t) => [t.id, t.name]));
  const parentOf = new Map(relationships.map((r) => [r.sourceColumnId, nameOf.get(r.targetTableId)]));
  return (
    <section aria-label="Draft" className="mt-4">
      <h3 className="text-[13px] font-medium">{plural(tables.length, "table")}</h3>
      <p className="mt-0.5 text-xs text-pretty text-muted-foreground">Take out what you don’t need. You can change everything else on the canvas.</p>
      <ul className="mt-2 divide-y divide-border rounded-md border border-border bg-panel-2">
        {tables.map((t) => (
          <li key={t.id} className="flex items-start gap-2 py-2 pr-1.5 pl-3">
            <div className="min-w-0 flex-1 py-0.5">
              <p translate="no" className="font-mono text-[13px] break-words">{t.name}</p>
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                {t.columns.map((c) => (
                  <li key={c.id} translate="no" className="inline-flex items-center gap-1 font-mono">
                    {c.isPrimaryKey && <KeyRound className="size-3" aria-label="Primary key" />}
                    {parentOf.has(c.id) && <Link2 className="size-3" aria-label={`Points at ${parentOf.get(c.id)}`} />}
                    {c.name}
                  </li>
                ))}
              </ul>
            </div>
            <TooltipIconButton
              icon={<X />}
              label={`Leave out ${t.name}`}
              disabled={tables.length === 1}
              onClick={() => onDraft({ ...draft, design: withoutTable(draft.design, t.id) })}
            />
          </li>
        ))}
      </ul>
      {draft.notes.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-pretty text-warn">{draft.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      )}
    </section>
  );
}

/** Columns that pointed at the table stay, as ordinary ones. */
function withoutTable({ tables, relationships }: DesignRequest, id: string): DesignRequest {
  const left = relationships.filter((r) => r.sourceTableId !== id && r.targetTableId !== id);
  const linked = new Set(left.map((r) => r.sourceColumnId));
  return {
    tables: tables.filter((t) => t.id !== id).map((t) => ({ ...t, columns: t.columns.map((c) => ({ ...c, isForeignKey: linked.has(c.id) })) })),
    relationships: left,
  };
}
