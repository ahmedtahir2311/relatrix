"use client";

import { memo, useState } from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import { KeyRound, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Table } from "@/types/schema.types";
import { useSchemaEditorStore } from "@/stores/schema.store";

export interface TableNodeData {
  table: Table;
  selected?: boolean;
  rowCount: number;
  onRowCountChange: (n: number) => void;
}

function TableNodeImpl({ data, selected }: NodeProps<TableNodeData>): React.ReactElement {
  const { table } = data;
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const selectTable = useSchemaEditorStore((s) => s.selectTable);
  const isSelected = selected || data.selected;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const startEdit = (e: React.MouseEvent): void => {
    e.stopPropagation();
    setDraft(String(data.rowCount));
    setEditing(true);
  };

  const commit = (): void => {
    const n = parseInt(draft, 10);
    if (!isNaN(n) && n >= 1) {
      data.onRowCountChange(Math.min(n, 1_000_000));
    }
    setEditing(false);
  };

  return (
    <div
      onClick={() => selectTable(table.id)}
      className={cn(
        "min-w-[240px] overflow-hidden rounded-lg border bg-panel shadow-xl",
        isSelected ? "border-primary shadow-primary/20" : "border-border",
      )}
    >
      <div
        className="flex items-center justify-between border-b border-border px-3 py-2"
        style={{ backgroundColor: `${table.color}22` }}
      >
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: table.color }} />
          <span className="font-mono text-xs font-semibold">{table.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">{table.columns.length} cols</span>
          {editing ? (
            <input
              type="number"
              min={1}
              max={1000000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
                if (e.key === "Escape") setEditing(false);
                e.stopPropagation();
              }}
              onClick={(e) => e.stopPropagation()}
              autoFocus
              className="w-16 rounded border border-primary bg-panel px-1 text-[10px] text-foreground focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={startEdit}
              title="Click to set row count for generation"
              className="rounded px-1 text-[10px] text-muted-foreground hover:bg-panel-2 hover:text-foreground"
            >
              ×{data.rowCount.toLocaleString()} rows
            </button>
          )}
        </div>
      </div>
      <div className="divide-y divide-border/60">
        {table.columns.map((c) => (
          <div
            key={c.id}
            onDoubleClick={(e) => {
              e.stopPropagation();
              selectColumn(table.id, c.id);
            }}
            className="relative flex items-center gap-2 px-3 py-1.5 hover:bg-panel-2"
          >
            <Handle type="target" position={Position.Left} id={`${c.id}-t`} className="!h-2 !w-2" />
            {c.isPrimaryKey ? (
              <KeyRound className="h-3 w-3 shrink-0 text-warn" />
            ) : c.isForeignKey ? (
              <Link2 className="h-3 w-3 shrink-0 text-info" />
            ) : (
              <Link2 className="h-3 w-3 shrink-0 text-muted-foreground/40" />
            )}
            <span className="flex-1 truncate font-mono text-[11px]">{c.name}</span>
            <span className="text-[10px] uppercase text-muted-foreground">{c.dataType}</span>
            <Handle type="source" position={Position.Right} id={`${c.id}-s`} className="!h-2 !w-2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export const TableNode = memo(TableNodeImpl, (prev, next) => {
  return (
    prev.data.table === next.data.table &&
    prev.data.selected === next.data.selected &&
    prev.selected === next.selected &&
    prev.data.rowCount === next.data.rowCount
  );
});
