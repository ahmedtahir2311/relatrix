"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import { KeyRound, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Table } from "@/types/schema.types";
import { useSchemaEditorStore } from "@/stores/schema.store";

export interface TableNodeData {
  table: Table;
  selected?: boolean;
}

function TableNodeImpl({ data, selected }: NodeProps<TableNodeData>): React.ReactElement {
  const { table } = data;
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const selectTable = useSchemaEditorStore((s) => s.selectTable);
  const isSelected = selected || data.selected;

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
        <span className="text-[10px] text-muted-foreground">{table.columns.length} cols</span>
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
    prev.selected === next.selected
  );
});
