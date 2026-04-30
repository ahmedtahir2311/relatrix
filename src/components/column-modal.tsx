"use client";

import { X } from "lucide-react";
import { useSchemaStore } from "@/lib/store";
import { DATA_TYPES, type DataType } from "@/lib/types";

export function ColumnModal(): React.ReactElement | null {
  const editing = useSchemaStore((s) => s.editingColumn);
  const tables = useSchemaStore((s) => s.tables);
  const close = useSchemaStore((s) => s.closeColumnEditor);
  const updateColumn = useSchemaStore((s) => s.updateColumn);

  if (!editing) return null;
  const table = tables.find((t) => t.id === editing.tableId);
  const column = table?.columns.find((c) => c.id === editing.columnId);
  if (!table || !column) return null;

  const setField = <K extends keyof typeof column>(key: K, value: (typeof column)[K]): void => {
    updateColumn(table.id, { ...column, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-[440px] rounded-lg border border-border bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted">
              Column · {table.name}
            </div>
            <div className="font-mono text-sm font-semibold">{column.name}</div>
          </div>
          <button type="button" onClick={close} className="text-muted hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <Field label="Name">
            <input
              value={column.name}
              onChange={(e) => setField("name", e.target.value)}
              className="w-full rounded-md border border-border bg-panel-2 px-3 py-1.5 font-mono text-xs outline-none focus:border-accent"
            />
          </Field>
          <Field label="Type">
            <select
              value={column.type}
              onChange={(e) => setField("type", e.target.value as DataType)}
              className="w-full rounded-md border border-border bg-panel-2 px-3 py-1.5 font-mono text-xs outline-none focus:border-accent"
            >
              {DATA_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Toggle label="Primary Key" value={column.primaryKey} onChange={(v) => setField("primaryKey", v)} />
            <Toggle label="Unique" value={column.unique} onChange={(v) => setField("unique", v)} />
            <Toggle label="Nullable" value={column.nullable} onChange={(v) => setField("nullable", v)} />
          </div>
          <Field label="Default Value">
            <input
              value={column.defaultValue ?? ""}
              placeholder="e.g. now() · 'pending' · 0"
              onChange={(e) => setField("defaultValue", e.target.value || undefined)}
              className="w-full rounded-md border border-border bg-panel-2 px-3 py-1.5 font-mono text-xs outline-none focus:border-accent"
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={close}
            className="rounded-md bg-gradient-to-r from-accent to-accent-2 px-4 py-1.5 text-xs font-medium text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }): React.ReactElement {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-wider text-muted">{label}</span>
      {children}
    </label>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }): React.ReactElement {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={`rounded-md border px-2 py-1.5 text-[11px] transition ${
        value
          ? "border-accent bg-accent/15 text-foreground"
          : "border-border bg-panel-2 text-muted hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}
