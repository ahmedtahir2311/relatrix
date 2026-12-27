"use client";

import { Copy, KeyRound, Link2, PanelLeftClose, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut } from "@/components/ui/dropdown-menu";
import { MoreMenu } from "@/components/ui/more-menu";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { cn, plural } from "@/lib/utils";
import { useCreateColumn, useCreateTable } from "../hooks/use-schemas";
import { useSchemaDeletion } from "../hooks/use-schema-deletion";
import { TABLE_COLORS } from "../lib/constants";
import { freeNumberedName } from "../lib/free-name";
import { useSchemaEditorStore } from "../stores/schema.store";
import { PanelRail } from "./panel-rail";
import type { Schema } from "@relatrix/contracts";

interface Props {
  schema: Schema;
  onUndo: () => void;
  onDuplicate: (tableId: string) => void;
  collapsed: boolean;
  onToggle: () => void;
}

// Hidden until the row is hovered or focused, but always there on touch screens
const ROW_ACTION =
  "text-muted-foreground hover:text-danger pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100";

const MENU_BUTTON =
  "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100 data-[state=open]:opacity-100!";

export function TablePanel({ schema, onUndo, onDuplicate, collapsed, onToggle }: Props): React.ReactElement {
  const selectedId = useSchemaEditorStore((s) => s.selectedTableId);
  const selectTable = useSchemaEditorStore((s) => s.selectTable);
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const createTable = useCreateTable(schema.id);
  const createColumn = useCreateColumn(schema.id);
  const { deleteTable, deleteColumn } = useSchemaDeletion(schema, onUndo);

  const selected = schema.tables.find((t) => t.id === selectedId);

  if (collapsed) {
    return <PanelRail side="left" label={`Tables (${schema.tables.length})`} openLabel="Show tables" onOpen={onToggle} />;
  }

  return (
    <aside
      aria-label="Tables"
      className="flex w-64 shrink-0 flex-col border-r border-border bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-20 max-lg:shadow-2xl"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border pr-2 pl-4">
        <h2 className="text-[13px] font-medium">
          Tables <span className="text-muted-foreground tabular-nums">{schema.tables.length}</span>
        </h2>
        <div className="flex items-center">
          <TooltipIconButton
            icon={<Plus />}
            label="Add table"
            disabled={createTable.isPending}
            onClick={() =>
              createTable.mutate({
                name: freeNumberedName("new_table_", schema.tables.length + 1, schema.tables),
                color: TABLE_COLORS[schema.tables.length % TABLE_COLORS.length],
              })
            }
          />
          <TooltipIconButton icon={<PanelLeftClose />} label="Hide tables" onClick={onToggle} />
        </div>
      </div>

      <ul className="min-h-24 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-2">
        {schema.tables.length === 0 && (
          <li className="px-2 py-6 text-center text-xs text-muted-foreground">Tables you add are listed here.</li>
        )}
        {schema.tables.map((t) => (
          <li
            key={t.id}
            className={cn(
              "group flex items-center rounded-md pr-1 transition-colors",
              t.id === selectedId ? "bg-primary/15" : "hover:bg-panel-2",
            )}
          >
            <button
              type="button"
              aria-pressed={t.id === selectedId}
              onClick={() => selectTable(t.id)}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-2 text-left"
            >
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: t.color }} aria-hidden="true" />
              <span className="min-w-0">
                <span translate="no" title={t.name} className="block truncate font-mono text-xs font-medium">{t.name}</span>
                <span className="block text-[11px] text-muted-foreground">{plural(t.columns.length, "column")}</span>
              </span>
            </button>
            <MoreMenu label={`Actions for table ${t.name}`} className={cn("size-8", MENU_BUTTON)}>
              <DropdownMenuItem onSelect={() => onDuplicate(t.id)}>
                <Copy aria-hidden="true" />Duplicate<DropdownMenuShortcut className="pointer-coarse:hidden">Ctrl/⌘ D</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => deleteTable(t.id)}>
                <Trash2 aria-hidden="true" />Delete<DropdownMenuShortcut className="pointer-coarse:hidden">Del</DropdownMenuShortcut>
              </DropdownMenuItem>
            </MoreMenu>
          </li>
        ))}
      </ul>

      {selected && (
        <div className="flex max-h-[45%] shrink-0 flex-col border-t border-border">
          <div className="flex items-center justify-between gap-2 py-2 pr-2 pl-4">
            <h3 className="min-w-0 truncate text-xs text-muted-foreground">
              Columns in <span translate="no" className="font-mono text-foreground">{selected.name}</span>
            </h3>
            <Button
              size="sm"
              variant="ghost"
              disabled={createColumn.isPending}
              onClick={() =>
                createColumn.mutate({
                  tableId: selected.id,
                  name: freeNumberedName("column_", selected.columns.length + 1, selected.columns),
                  dataType: "VARCHAR",
                  isPrimaryKey: false,
                  isNullable: true,
                  isUnique: false,
                })
              }
            >
              <Plus aria-hidden="true" />
              Add
            </Button>
          </div>
          <ul className="overflow-y-auto overscroll-contain px-2 pb-2">
            {selected.columns.map((c) => (
              <li key={c.id} className="group flex items-center rounded-md pr-1 transition-colors hover:bg-panel-2">
                <button
                  type="button"
                  onClick={() => selectColumn(selected.id, c.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left"
                >
                  <ColumnIcon isPrimaryKey={c.isPrimaryKey} isForeignKey={c.isForeignKey} />
                  <span translate="no" title={c.name} className="truncate font-mono text-xs">{c.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{c.dataType}</span>
                </button>
                <TooltipIconButton
                  icon={<Trash2 className="size-3.5" />}
                  label={`Delete column ${c.name}`}
                  side="right"
                  className={ROW_ACTION}
                  onClick={() => deleteColumn(c.id)}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

/** Keeps its width without an icon, so column names stay aligned. */
export function ColumnIcon({ isPrimaryKey, isForeignKey }: { isPrimaryKey: boolean; isForeignKey: boolean }): React.ReactElement {
  if (isPrimaryKey) return <KeyRound className="size-3 shrink-0 text-warn" aria-label="Primary key" />;
  if (isForeignKey) return <Link2 className="size-3 shrink-0 text-info" aria-label="Foreign key" />;
  return <span className="size-3 shrink-0" />;
}
