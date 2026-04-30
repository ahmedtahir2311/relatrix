"use client";

import clsx from "clsx";
import { Database, Plus, Trash2, KeyRound, Link2 } from "lucide-react";
import { useSchemaStore } from "@/lib/store";

export function TablesSidebar(): React.ReactElement {
  const tables = useSchemaStore((s) => s.tables);
  const relationships = useSchemaStore((s) => s.relationships);
  const selectedId = useSchemaStore((s) => s.selectedTableId);
  const select = useSchemaStore((s) => s.selectTable);
  const addTable = useSchemaStore((s) => s.addTable);
  const removeTable = useSchemaStore((s) => s.removeTable);
  const renameTable = useSchemaStore((s) => s.renameTable);
  const addColumn = useSchemaStore((s) => s.addColumn);
  const removeColumn = useSchemaStore((s) => s.removeColumn);
  const openColumnEditor = useSchemaStore((s) => s.openColumnEditor);

  const selected = tables.find((t) => t.id === selectedId);

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-panel">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-accent" />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Tables ({tables.length})
          </span>
        </div>
        <button
          type="button"
          onClick={addTable}
          className="rounded-md border border-border bg-panel-2 p-1 text-muted hover:text-foreground"
          title="Add table"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {tables.map((t) => {
          const active = t.id === selectedId;
          const fkCount = relationships.filter(
            (r) => r.sourceTableId === t.id || r.targetTableId === t.id,
          ).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => select(t.id)}
              className={clsx(
                "group mb-1 flex w-full items-center justify-between rounded-md border px-3 py-2 text-left transition",
                active
                  ? "border-accent/60 bg-accent/10"
                  : "border-transparent hover:bg-panel-2",
              )}
            >
              <div className="min-w-0">
                <div className="truncate font-mono text-xs font-medium">
                  {t.name}
                </div>
                <div className="text-[10px] text-muted">
                  {t.columns.length} cols · {fkCount} rels
                </div>
              </div>
              <Trash2
                role="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeTable(t.id);
                }}
                className="h-3.5 w-3.5 cursor-pointer text-muted opacity-0 group-hover:opacity-100 hover:text-danger"
              />
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="border-t border-border bg-panel-2/50">
          <div className="flex items-center justify-between border-b border-border px-4 py-2">
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] uppercase tracking-wider text-muted">
                Editing
              </span>
              <input
                value={selected.name}
                onChange={(e) => renameTable(selected.id, e.target.value)}
                className="bg-transparent font-mono text-xs font-semibold outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => addColumn(selected.id)}
              className="flex items-center gap-1 rounded-md border border-border bg-panel px-2 py-1 text-[10px] text-muted hover:text-foreground"
            >
              <Plus className="h-3 w-3" /> Column
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto px-2 py-2">
            {selected.columns.map((c) => (
              <div
                key={c.id}
                className="group mb-1 flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-panel"
              >
                <button
                  type="button"
                  onClick={() => openColumnEditor(selected.id, c.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  {c.primaryKey ? (
                    <KeyRound className="h-3 w-3 text-warn" />
                  ) : (
                    <Link2 className="h-3 w-3 text-muted/50" />
                  )}
                  <span className="truncate font-mono text-xs">{c.name}</span>
                  <span className="ml-auto text-[10px] text-muted">
                    {c.type}
                  </span>
                </button>
                <Trash2
                  role="button"
                  onClick={() => removeColumn(selected.id, c.id)}
                  className="ml-2 h-3 w-3 cursor-pointer text-muted opacity-0 group-hover:opacity-100 hover:text-danger"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
