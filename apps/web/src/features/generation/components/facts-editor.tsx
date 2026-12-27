"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FACT_LABELS, allTables, amountColumns, datedTables, emptyDates, links, newFact, type FactDraft, type Option } from "../lib/facts";
import { MAX_FACTS, type FactType, type Schema } from "@relatrix/contracts";

interface Props {
  schema: Schema;
  facts: FactDraft[];
  onChange: (facts: FactDraft[]) => void;
}

/** A list of things that should be true of the rows. */
export function FactsEditor({ schema, facts, onChange }: Props): React.ReactElement {
  const change = (index: number, patch: Partial<FactDraft>): void => onChange(facts.map((f, i) => (i === index ? { ...f, ...patch } : f)));

  return (
    <div className="mt-4 space-y-3">
      <ol className="space-y-3">
        {facts.map((fact, i) => (
          // Facts have no ID; only the last one is ever added
          <li key={`${i} ${fact.type}`} className="rounded-md border border-border bg-panel-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-medium">{FACT_LABELS[fact.type].label}</p>
                <p className="text-xs text-pretty text-muted-foreground">{FACT_LABELS[fact.type].hint}</p>
              </div>
              <Button size="icon-sm" variant="ghost" aria-label={`Remove ${FACT_LABELS[fact.type].label.toLowerCase()}`} onClick={() => onChange(facts.filter((_, n) => n !== i))}>
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <FactFields schema={schema} fact={fact} onChange={(patch) => change(i, patch)} />
            </div>
          </li>
        ))}
      </ol>
      {facts.length < MAX_FACTS && (
        // Its value stays empty, so that the same kind can be added again
        <Select value="" onValueChange={(type) => onChange([...facts, newFact(type as FactType)])}>
          <SelectTrigger aria-label="Add a fact" className="w-full">
            <SelectValue placeholder="Add a fact…" />
          </SelectTrigger>
          <SelectContent position="popper">
            {Object.entries(FACT_LABELS).map(([type, { label }]) => (
              <SelectItem key={type} value={type}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

const COUNT_ROWS = "rows";

function FactFields({ schema, fact, onChange }: { schema: Schema; fact: FactDraft; onChange: (patch: Partial<FactDraft>) => void }): React.ReactElement {
  const percent = (label: string, min: number, max: number): React.ReactElement => (
    <Field label={label}>
      <NumberInput min={min} max={max} value={fact.percent ?? 0} onCommit={(n) => onChange({ percent: n })} className="tabular-nums" />
    </Field>
  );
  const count = (label: string, min: number, max: number): React.ReactElement => (
    <Field label={label}>
      <NumberInput min={min} max={max} value={fact.count ?? min} onCommit={(n) => onChange({ count: n })} className="tabular-nums" />
    </Field>
  );

  switch (fact.type) {
    case "growth":
      return (
        <>
          <Choice label="Table" value={fact.tableId} options={datedTables(schema)} onChange={(tableId) => onChange({ tableId, amountColumnId: null })} />
          <Choice
            label="What grows"
            value={fact.amountColumnId ?? COUNT_ROWS}
            options={[{ value: COUNT_ROWS, label: "Number of rows" }, ...amountColumns(schema.tables.find((t) => t.id === fact.tableId))]}
            onChange={(id) => onChange({ amountColumnId: id === COUNT_ROWS ? null : id })}
          />
          {percent("Percent a month", -50, 100)}
          <Field label="Months">
            <NumberInput min={2} max={24} value={fact.months ?? 12} onCommit={(months) => onChange({ months })} className="tabular-nums" />
          </Field>
        </>
      );
    case "share":
      return (
        <>
          <Choice
            label="Date"
            value={fact.tableId && fact.columnId ? `${fact.tableId} ${fact.columnId}` : undefined}
            options={emptyDates(schema)}
            onChange={(ids) => onChange({ tableId: ids.split(" ")[0], columnId: ids.split(" ")[1] })}
          />
          {percent("Percent of rows", 0, 100)}
        </>
      );
    case "top":
      return (
        <>
          <Choice label="Best of" value={fact.linkColumnId} options={links(schema)} onChange={(linkColumnId) => onChange({ linkColumnId })} />
          {percent("Percent of them", 1, 90)}
        </>
      );
    case "burst":
      return (
        <>
          <Choice label="From one of" value={fact.linkColumnId} options={links(schema)} onChange={(linkColumnId) => onChange({ linkColumnId })} />
          {count("Rows in an hour", 5, 200)}
        </>
      );
    case "duplicate":
      return (
        <>
          <Choice label="Table" value={fact.tableId} options={allTables(schema)} onChange={(tableId) => onChange({ tableId })} />
          {count("Rows", 1, 50)}
        </>
      );
    case "missing_day":
      return <Choice label="Table" value={fact.tableId} options={datedTables(schema)} onChange={(tableId) => onChange({ tableId })} />;
  }
}

function Choice({ label, value, options, onChange }: { label: string; value: string | undefined; options: Option[]; onChange: (value: string) => void }): React.ReactElement {
  return (
    <Field label={label}>
      <Select value={value ?? ""} onValueChange={onChange} disabled={options.length === 0}>
        <SelectTrigger className="w-full min-w-0">
          <SelectValue placeholder={options.length === 0 ? "Nothing fits" : "Choose"} />
        </SelectTrigger>
        <SelectContent position="popper">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
