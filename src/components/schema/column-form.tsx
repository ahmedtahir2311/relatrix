"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUpdateColumn } from "@/hooks/queries/use-schemas";
import { useSchemaEditorStore } from "@/stores/schema.store";
import { DATA_TYPES, type Column, type DataType, type Schema } from "@/types/schema.types";
import { FAKER_PROVIDERS_BY_TYPE } from "@/lib/constants";
import { cn } from "@/lib/utils";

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
  useEffect(() => setDraft(column), [column?.id]);

  if (!open || !draft || !table) return null;

  const setField = <K extends keyof Column>(key: K, value: Column[K]): void => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  };

  const save = (): void => {
    if (!draft) return;
    update.mutate({
      id: draft.id,
      name: draft.name,
      dataType: draft.dataType,
      isPrimaryKey: draft.isPrimaryKey,
      isNullable: draft.isNullable,
      isUnique: draft.isUnique,
      defaultValue: draft.defaultValue,
      fakerProvider: draft.fakerProvider,
    });
    selectColumn(table.id, null);
  };

  const providers = FAKER_PROVIDERS_BY_TYPE[draft.dataType] ?? [];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && selectColumn(table.id, null)}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Column · {table.name}
            </span>
            <div className="mt-0.5 font-mono text-sm">{draft.name}</div>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Edit column name, type, constraints, and faker provider.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="col-name">Name</Label>
            <Input
              id="col-name"
              value={draft.name}
              onChange={(e) => setField("name", e.target.value)}
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={draft.dataType} onValueChange={(v) => setField("dataType", v as DataType)}>
              <SelectTrigger className="font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATA_TYPES.map((t) => (
                  <SelectItem key={t} value={t} className="font-mono">
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Toggle label="Primary Key" value={draft.isPrimaryKey} onChange={(v) => setField("isPrimaryKey", v)} />
            <Toggle label="Unique" value={draft.isUnique} onChange={(v) => setField("isUnique", v)} />
            <Toggle label="Nullable" value={draft.isNullable} onChange={(v) => setField("isNullable", v)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="col-default">Default Value</Label>
            <Input
              id="col-default"
              value={draft.defaultValue ?? ""}
              placeholder="e.g. now() · 'pending' · 0"
              onChange={(e) => setField("defaultValue", e.target.value || undefined)}
              className="font-mono"
            />
          </div>

          {providers.length > 0 && (
            <div className="space-y-1.5">
              <Label>Faker Provider</Label>
              <Select
                value={draft.fakerProvider ?? "auto"}
                onValueChange={(v) => setField("fakerProvider", v === "auto" ? undefined : v)}
              >
                <SelectTrigger className="font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (by type)</SelectItem>
                  {providers.map((p) => (
                    <SelectItem key={p} value={p} className="font-mono">
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => selectColumn(table.id, null)}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={cn(
        "rounded-md border px-2 py-1.5 text-[11px] transition",
        value
          ? "border-primary bg-primary/15 text-foreground"
          : "border-border bg-panel-2 text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}
