"use client";

import { memo, useState } from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import { KeyRound, Link2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSchemaEditorStore } from "../stores/schema.store";
import type {
  DataType,
  Table,
} from "@relatrix/contracts";

const QUICK_TYPES: DataType[] = ["VARCHAR", "INTEGER", "BOOLEAN", "UUID", "TIMESTAMP", "TEXT", "BIGINT", "DECIMAL"];

export interface TableNodeData {
  table: Table;
  selected?: boolean;
  rowCount: number;
  onRowCountChange: (n: number) => void;
  onAddColumn: (payload: { name: string; dataType: DataType; isPrimaryKey: boolean }) => void;
}

function TableNodeImpl({ data, selected }: NodeProps<TableNodeData>): React.ReactElement {
  const { table } = data;
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const selectTable = useSchemaEditorStore((s) => s.selectTable);
  const isSelected = selected || data.selected;

  const [editingRowCount, setEditingRowCount] = useState(false);
  const [rowDraft, setRowDraft] = useState("");

  const startEditRowCount = (e: React.MouseEvent): void => {
    e.stopPropagation();
    setRowDraft(String(data.rowCount));
    setEditingRowCount(true);
  };

  const commitRowCount = (): void => {
    const n = parseInt(rowDraft, 10);
    if (!isNaN(n) && n >= 1) data.onRowCountChange(Math.min(n, 1_000_000));
    setEditingRowCount(false);
  };

  const [addingCol, setAddingCol] = useState(false);
  const [colName, setColName] = useState("");
  const [colType, setColType] = useState<DataType>("VARCHAR");
  const [colIsPk, setColIsPk] = useState(false);

  const openAddCol = (e: React.MouseEvent): void => {
    e.stopPropagation();
    setColName("");
    setColType("VARCHAR");
    setColIsPk(false);
    setAddingCol(true);
  };

  const commitAddCol = (e?: React.FormEvent): void => {
    e?.preventDefault();
    const name = colName.trim();
    if (name) data.onAddColumn({ name, dataType: colType, isPrimaryKey: colIsPk });
    setAddingCol(false);
  };

  const cancelAddCol = (): void => {
    setAddingCol(false);
  };

  return (
    <div
      onClick={() => selectTable(table.id)}
      className={cn(
        "min-w-[240px] overflow-hidden rounded-lg border bg-panel shadow-xl",
        isSelected ? "border-primary shadow-primary/20" : "border-border",
      )}
    >
      {/* Header */}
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
          {editingRowCount ? (
            <input
              type="number"
              min={1}
              max={1_000_000}
              value={rowDraft}
              onChange={(e) => setRowDraft(e.target.value)}
              onBlur={commitRowCount}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRowCount();
                if (e.key === "Escape") setEditingRowCount(false);
                e.stopPropagation();
              }}
              onClick={(e) => e.stopPropagation()}
              autoFocus
              className="w-16 rounded border border-primary bg-panel px-1 text-[10px] text-foreground focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={startEditRowCount}
              title="Click to set row count for seeding"
              className="rounded px-1 text-[10px] text-muted-foreground hover:bg-panel-2 hover:text-foreground"
            >
              ×{data.rowCount.toLocaleString()} rows
            </button>
          )}
        </div>
      </div>

      {/* Columns */}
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

      {/* Quick add column footer */}
      <div className="border-t border-border/60">
        {addingCol ? (
          <form
            onSubmit={commitAddCol}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 p-2"
          >
            <input
              autoFocus
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") cancelAddCol();
                e.stopPropagation();
              }}
              placeholder="column_name"
              className="min-w-0 flex-1 rounded border border-border bg-panel-2 px-1.5 py-1 font-mono text-[10px] focus:border-primary focus:outline-none"
            />
            <select
              value={colType}
              onChange={(e) => setColType(e.target.value as DataType)}
              onClick={(e) => e.stopPropagation()}
              className="rounded border border-border bg-panel-2 px-1 py-1 text-[10px] focus:outline-none"
            >
              {QUICK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button
              type="button"
              title="Primary key"
              onClick={(e) => {
                e.stopPropagation();
                setColIsPk((v) => !v);
              }}
              className={cn(
                "rounded border px-1 py-1 text-[9px] font-semibold transition",
                colIsPk
                  ? "border-warn/60 bg-warn/15 text-warn"
                  : "border-border bg-panel-2 text-muted-foreground hover:text-foreground",
              )}
            >
              PK
            </button>
            <button
              type="submit"
              title="Add column"
              className="rounded border border-border bg-panel-2 px-1.5 py-1 text-[10px] text-muted-foreground hover:text-foreground"
            >
              ✓
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={openAddCol}
            className="flex w-full items-center justify-center gap-1 py-1.5 text-[10px] text-muted-foreground hover:bg-panel-2 hover:text-foreground"
          >
            <Plus className="h-3 w-3" />
            Add column
          </button>
        )}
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
