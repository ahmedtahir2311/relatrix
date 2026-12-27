"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { InfoTip } from "@/components/ui/info-tip";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUpdateColumn } from "../hooks/use-schemas";
import { useSchemaEditorStore } from "../stores/schema.store";
import type { Term } from "@/lib/glossary";
import { cn } from "@/lib/utils";
import {
  type Column,
  createColumnSchema,
  DATA_TYPES,
  type DataType,
  FAKER_PROVIDERS_BY_TYPE, MAX_PROVIDER_LENGTH,
  type Schema,
} from "@relatrix/contracts";

// The same rules the API applies to these two fields
const columnSchema = createColumnSchema.pick({ name: true, defaultValue: true });

interface Props {
  schema: Schema;
}

export function ColumnForm({ schema }: Props): React.ReactElement | null {
  const tableId = useSchemaEditorStore((s) => s.selectedTableId);
  const columnId = useSchemaEditorStore((s) => s.selectedColumnId);
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const update = useUpdateColumn(schema.id);

  const table = schema.tables.find((t) => t.id === tableId);
  const column = table?.columns.find((c) => c.id === columnId) ?? null;
  const open = Boolean(column);

  const [draft, setDraft] = useState<Column | null>(column);
  const [nameError, setNameError] = useState<string | null>(null);
  const [defaultError, setDefaultError] = useState<string | null>(null);

  // Reset the draft whenever the selected column changes, adjusted directly
  // during render rather than in an effect (see connection-form.tsx for why).
  const [prevColumnId, setPrevColumnId] = useState(column?.id);
  if (column?.id !== prevColumnId) {
    setPrevColumnId(column?.id);
    setDraft(column);
    setNameError(null);
    setDefaultError(null);
  }

  if (!open || !draft || !table) return null;

  const setField = <K extends keyof Column>(key: K, value: Column[K]): void => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  };

  const save = (): void => {
    if (!draft) return;
    const result = columnSchema.safeParse({ name: draft.name, defaultValue: draft.defaultValue });
    if (!result.success) {
      for (const issue of result.error.issues) {
        const f = issue.path[0];
        if (f === "name") setNameError(issue.message);
        else if (f === "defaultValue") setDefaultError(issue.message);
      }
      return;
    }
    setNameError(null);
    setDefaultError(null);
    update.mutate(
      {
        id: draft.id,
        name: draft.name,
        dataType: draft.dataType,
        isPrimaryKey: draft.isPrimaryKey,
        isNullable: draft.isNullable,
        isUnique: draft.isUnique,
        defaultValue: draft.defaultValue,
        // An empty list is no choice
        fakerProvider: draft.fakerProvider?.trim() === OWN_LIST ? null : draft.fakerProvider,
      },
      {
        onSuccess: () => selectColumn(table.id, null),
        onError: (err) => {
          const message = (err as { message?: string })?.message ?? "Could not save column";
          const lc = message.toLowerCase();
          if (lc.includes("name")) setNameError(message);
          else toast.error("Could not save column", { description: message });
        },
      },
    );
  };

  const setType = (dataType: DataType): void => {
    const offers = FAKER_PROVIDERS_BY_TYPE[dataType];
    const keep = draft.fakerProvider && (offers.includes(draft.fakerProvider) || (isOwnList(draft.fakerProvider) && offers.length > 0));
    setDraft({ ...draft, dataType, fakerProvider: keep ? draft.fakerProvider : null });
  };

  // A column saved with a provider that is no longer listed keeps it
  const offered = FAKER_PROVIDERS_BY_TYPE[draft.dataType];
  const providers =
    draft.fakerProvider && !isOwnList(draft.fakerProvider) && !offered.includes(draft.fakerProvider) ? [draft.fakerProvider, ...offered] : offered;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && selectColumn(table.id, null)}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>
            Edit <span translate="no" className="font-mono">{table.name}.{column?.name}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Edit column name, type, constraints, and faker provider.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => { e.preventDefault(); save(); }}
          noValidate
          className="grid gap-4"
        >
          <Field label="Name" error={nameError}>
            <Input
              value={draft.name}
              onChange={(e) => { setField("name", e.target.value); setNameError(null); }}
              className="font-mono"
            />
          </Field>

          <Field label="Type" info="columnType">
            <Select value={draft.dataType} onValueChange={(v) => setType(v as DataType)}>
              <SelectTrigger className="w-full font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATA_TYPES.map((t) => (
                  <SelectItem key={t} value={t} className="font-mono">{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid grid-cols-3 gap-2">
            <Toggle label="Primary key" info="primaryKey" value={draft.isPrimaryKey} onChange={(v) => setField("isPrimaryKey", v)} />
            <Toggle label="Unique" info="unique" value={draft.isUnique} onChange={(v) => setField("isUnique", v)} />
            <Toggle label="Nullable" info="nullable" value={draft.isNullable} onChange={(v) => setField("isNullable", v)} />
          </div>

          <Field label="Default value" info="defaultValue" error={defaultError}>
            <Input
              value={draft.defaultValue ?? ""}
              placeholder="e.g. now() · 'pending' · 0"
              onChange={(e) => { setField("defaultValue", e.target.value || null); setDefaultError(null); }}
              className="font-mono"
            />
          </Field>

          {providers.length > 0 && (
            <Field label="Fake data" info="fakeData">
              <Select
                value={isOwnList(draft.fakerProvider) ? OWN_LIST : (draft.fakerProvider ?? "auto")}
                onValueChange={(v) => setField("fakerProvider", v === "auto" ? null : v)}
              >
                <SelectTrigger className="w-full font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Automatic (by type)</SelectItem>
                  <SelectItem value={OWN_LIST}>My own values</SelectItem>
                  {providers.map((p) => (
                    <SelectItem key={p} value={p} className="font-mono">{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
          </Field>
          )}

          {isOwnList(draft.fakerProvider) && (
            <Field label="Values" hint="Separated by commas. Repeat one to get it more often.">
              <Input
                value={draft.fakerProvider.slice(OWN_LIST.length)}
                placeholder="paid, shipped, delivered"
                maxLength={MAX_PROVIDER_LENGTH - OWN_LIST.length}
                onChange={(e) => setField("fakerProvider", OWN_LIST + e.target.value)}
              />
            </Field>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => selectColumn(table.id, null)}>Cancel</Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save column"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A provider that picks from the values after it. */
const OWN_LIST = "list:";

function isOwnList(provider: string | null): provider is string {
  return provider?.startsWith(OWN_LIST) ?? false;
}

function Toggle({ label, info, value, onChange }: { label: string; info: Term; value: boolean; onChange: (v: boolean) => void }): React.ReactElement {
  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        aria-pressed={value}
        onClick={() => onChange(!value)}
        className={cn(
          "min-h-9 min-w-0 flex-1 rounded-md border px-2 py-1.5 text-xs transition-colors",
          value ? "border-primary bg-primary/15 text-foreground" : "border-border bg-panel-2 text-muted-foreground hover:text-foreground",
        )}
      >
        {label}
      </button>
      <InfoTip term={info} />
    </div>
  );
}
