"use client";

import { Edit3 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useSchemaEditorStore } from "@/stores/schema.store";
import { useUpdateRelationship, useUpdateTable } from "@/hooks/queries/use-schemas";
import { TABLE_COLORS } from "@/lib/constants";
import type { Schema } from "@/types/schema.types";

interface Props {
  schema: Schema;
}

export function PropertyPanel({ schema }: Props): React.ReactElement {
  const tableId = useSchemaEditorStore((s) => s.selectedTableId);
  const columnId = useSchemaEditorStore((s) => s.selectedColumnId);
  const relId = useSchemaEditorStore((s) => s.selectedRelationshipId);
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const updateTable = useUpdateTable(schema.id);
  const updateRel = useUpdateRelationship(schema.id);

  const table = schema.tables.find((t) => t.id === tableId);
  const rel = schema.relationships.find((r) => r.id === relId);

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-panel">
      <div className="flex h-10 items-center border-b border-border px-4">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Properties
        </span>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {!table && !rel && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
            <Edit3 className="h-6 w-6 text-muted-foreground/50" />
            Select a table or relationship to edit its properties.
          </div>
        )}

        {table && (
          <div className="space-y-4">
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Table</Label>
              <Input
                value={table.name}
                onChange={(e) => updateTable.mutate({ id: table.id, name: e.target.value })}
                className="mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Display Name</Label>
              <Input
                value={table.displayName}
                onChange={(e) => updateTable.mutate({ id: table.id, displayName: e.target.value })}
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Color</Label>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {TABLE_COLORS.map((c) => (
                  <Tooltip key={c}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => updateTable.mutate({ id: table.id, color: c })}
                        className="h-6 w-6 rounded-md border border-border"
                        style={{
                          backgroundColor: c,
                          outline: table.color === c ? "2px solid white" : undefined,
                          outlineOffset: 1,
                        }}
                        aria-label={`Color ${c}`}
                      />
                    </TooltipTrigger>
                    <TooltipContent>{c}</TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Columns ({table.columns.length})
              </Label>
              <div className="mt-1.5 space-y-1">
                {table.columns.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectColumn(table.id, c.id)}
                    className="flex w-full items-center justify-between rounded-md border border-border bg-panel-2 px-2.5 py-1.5 text-left text-xs hover:bg-panel-3"
                  >
                    <span className="font-mono">{c.name}</span>
                    <span className="flex items-center gap-1">
                      {c.isPrimaryKey && (
                        <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                          PK
                        </Badge>
                      )}
                      {c.isForeignKey && (
                        <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                          FK
                        </Badge>
                      )}
                      <span className="text-[10px] text-muted-foreground">{c.dataType}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {rel && !table && (
          <div className="space-y-4">
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Relationship
              </Label>
              <div className="mt-1 rounded-md border border-border bg-panel-2 p-2 font-mono text-xs">
                {schema.tables.find((t) => t.id === rel.sourceTableId)?.name} →{" "}
                {schema.tables.find((t) => t.id === rel.targetTableId)?.name}
              </div>
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Type</Label>
              <Select
                value={rel.relationshipType}
                onValueChange={(v) =>
                  updateRel.mutate({
                    id: rel.id,
                    relationshipType: v as "ONE_TO_ONE" | "ONE_TO_MANY" | "MANY_TO_MANY",
                  })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ONE_TO_ONE">One-to-One (1:1)</SelectItem>
                  <SelectItem value="ONE_TO_MANY">One-to-Many (1:N)</SelectItem>
                  <SelectItem value="MANY_TO_MANY">Many-to-Many (M:N)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Min</Label>
                <Input
                  type="number"
                  value={rel.minCardinality}
                  onChange={(e) =>
                    updateRel.mutate({ id: rel.id, minCardinality: Number(e.target.value) })
                  }
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Max</Label>
                <Input
                  type="number"
                  value={rel.maxCardinality}
                  onChange={(e) =>
                    updateRel.mutate({ id: rel.id, maxCardinality: Number(e.target.value) })
                  }
                  className="mt-1 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">On Delete</Label>
              <Select
                value={rel.onDelete}
                onValueChange={(v) =>
                  updateRel.mutate({
                    id: rel.id,
                    onDelete: v as "CASCADE" | "SET_NULL" | "RESTRICT" | "NO_ACTION",
                  })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASCADE">CASCADE</SelectItem>
                  <SelectItem value="SET_NULL">SET NULL</SelectItem>
                  <SelectItem value="RESTRICT">RESTRICT</SelectItem>
                  <SelectItem value="NO_ACTION">NO ACTION</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

