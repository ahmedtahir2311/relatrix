"use client";

import { ChevronsLeft, ChevronsRight, Database, KeyRound, Link2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  useCreateColumn,
  useCreateTable,
  useDeleteColumn,
  useDeleteTable,
  useUpdateTable,
} from "@/hooks/queries/use-schemas";
import { useSchemaEditorStore } from "@/stores/schema.store";
import { TABLE_COLORS } from "@/lib/constants";
import type { Schema } from "@/types/schema.types";

interface Props {
  schema: Schema;
  onUndo: () => void;
  collapsed?: boolean;
  onToggle?: () => void;
}

export function TablePanel({ schema, onUndo, collapsed, onToggle }: Props): React.ReactElement {
  const selectedId = useSchemaEditorStore((s) => s.selectedTableId);
  const selectTable = useSchemaEditorStore((s) => s.selectTable);
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);

  const createTable = useCreateTable(schema.id);
  const deleteTable = useDeleteTable(schema.id);
  const updateTable = useUpdateTable(schema.id);
  const createColumn = useCreateColumn(schema.id);
  const deleteColumn = useDeleteColumn(schema.id);

  const selected = schema.tables.find((t) => t.id === selectedId);

  if (collapsed) {
    return (
      <aside className="flex w-9 shrink-0 flex-col items-center border-r border-border bg-panel py-3 gap-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggle}
              className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-panel-2 text-muted-foreground hover:text-foreground transition"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Expand tables panel</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="[writing-mode:vertical-rl] rotate-180 text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/50 select-none">
              Tables ({schema.tables.length})
            </span>
          </TooltipTrigger>
          <TooltipContent side="right">Tables ({schema.tables.length})</TooltipContent>
        </Tooltip>
      </aside>
    );
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-panel">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Database className="h-3.5 w-3.5 text-primary" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Tables ({schema.tables.length})
          </span>
        </div>
        <div className="flex items-center gap-1">
          <TooltipIconButton
            icon={<Plus className="h-3.5 w-3.5" />}
            label="Add table"
            className="h-6 w-6"
            onClick={() =>
              createTable.mutate({
                name: `new_table_${schema.tables.length + 1}`,
                color: TABLE_COLORS[schema.tables.length % TABLE_COLORS.length],
              })
            }
          />
          <TooltipIconButton
            icon={<ChevronsLeft className="h-3.5 w-3.5" />}
            label="Collapse panel"
            className="h-6 w-6"
            onClick={onToggle}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {schema.tables.map((t) => {
          const active = t.id === selectedId;
          const fkCount = schema.relationships.filter(
            (r) => r.sourceTableId === t.id || r.targetTableId === t.id,
          ).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTable(t.id)}
              className={cn(
                "group mb-1 flex w-full items-center justify-between rounded-md border px-3 py-2 text-left transition",
                active
                  ? "border-primary/60 bg-primary/10"
                  : "border-transparent hover:bg-panel-2",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: t.color }} />
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs font-medium">{t.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {t.columns.length} cols · {fkCount} rels
                  </div>
                </div>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    role="button"
                    aria-label={`Delete table ${t.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteTable.mutate(t.id);
                      toast.success(`Table "${t.name}" deleted`, {
                        action: { label: "Undo", onClick: onUndo },
                      });
                    }}
                    className="cursor-pointer opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-danger" />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="left">Delete table</TooltipContent>
              </Tooltip>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="border-t border-border bg-panel-2/40">
          <div className="flex items-center justify-between border-b border-border px-4 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Editing
              </div>
              <Input
                value={selected.name}
                onChange={(e) =>
                  updateTable.mutate({ id: selected.id, name: e.target.value })
                }
                className="h-7 border-transparent bg-transparent px-0 font-mono text-xs font-semibold focus-visible:border-border"
              />
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[10px]"
              onClick={() =>
                createColumn.mutate({
                  tableId: selected.id,
                  name: `column_${selected.columns.length + 1}`,
                  dataType: "VARCHAR",
                  isPrimaryKey: false,
                  isNullable: true,
                  isUnique: false,
                })
              }
            >
              <Plus className="mr-1 h-3 w-3" /> Column
            </Button>
          </div>
          <div className="max-h-72 overflow-y-auto px-2 py-2">
            {selected.columns.map((c) => (
              <div
                key={c.id}
                className="group mb-1 flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-panel"
              >
                <button
                  type="button"
                  onClick={() => selectColumn(selected.id, c.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  {c.isPrimaryKey ? (
                    <KeyRound className="h-3 w-3 text-warn" />
                  ) : c.isForeignKey ? (
                    <Link2 className="h-3 w-3 text-info" />
                  ) : (
                    <Link2 className="h-3 w-3 text-muted-foreground/40" />
                  )}
                  <span className="truncate font-mono text-xs">{c.name}</span>
                  <span className="ml-auto text-[10px] text-muted-foreground">{c.dataType}</span>
                </button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      role="button"
                      aria-label={`Delete column ${c.name}`}
                      onClick={() => {
                      deleteColumn.mutate(c.id);
                      toast.success(`Column "${c.name}" deleted`, {
                        action: { label: "Undo", onClick: onUndo },
                      });
                    }}
                      className="ml-2 cursor-pointer opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3 text-muted-foreground hover:text-danger" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="left">Delete column</TooltipContent>
                </Tooltip>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
