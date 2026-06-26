"use client";

import { useEffect, useState } from "react";
import { ChevronsLeft, ChevronsRight, Clock, Download, Edit3, XCircle } from "lucide-react";
import { ExportHistory } from "@/components/export/export-history";
import { formatDistanceToNow } from "date-fns";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useSchemaEditorStore } from "@/stores/schema.store";
import { useUpdateRelationship, useUpdateTable, useReplaceSchema } from "@/hooks/queries/use-schemas";
import { useHistoryStore } from "@/stores/history.store";
import { TABLE_COLORS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Schema } from "@/types/schema.types";

const EMPTY_SNAPSHOTS: Schema[] = [];

interface Props {
  schema: Schema;
  collapsed?: boolean;
  onToggle?: () => void;
}

export function PropertyPanel({ schema, collapsed, onToggle }: Props): React.ReactElement {
  const [view, setView] = useState<"properties" | "history" | "exports">("properties");

  const tableId = useSchemaEditorStore((s) => s.selectedTableId);
  const relId = useSchemaEditorStore((s) => s.selectedRelationshipId);
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const updateTable = useUpdateTable(schema.id);
  const updateRel = useUpdateRelationship(schema.id);
  const replaceSchema = useReplaceSchema(schema.id);

  const snapshots = useHistoryStore((s) => s.bySchemaId[schema.id]?.past ?? EMPTY_SNAPSHOTS);

  const table = schema.tables.find((t) => t.id === tableId);
  const rel = schema.relationships.find((r) => r.id === relId);

  const [localName, setLocalName] = useState(table?.name ?? "");
  const [localDisplayName, setLocalDisplayName] = useState(table?.displayName ?? "");
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    setLocalName(table?.name ?? "");
    setLocalDisplayName(table?.displayName ?? "");
    setNameError(null);
  }, [table?.id]);

  if (collapsed) {
    return (
      <aside className="flex w-9 shrink-0 flex-col items-center border-l border-border bg-panel py-3 gap-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggle}
              className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-panel-2 text-muted-foreground hover:text-foreground transition"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="left">Expand properties panel</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="[writing-mode:vertical-rl] text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/50 select-none">
              Properties
            </span>
          </TooltipTrigger>
          <TooltipContent side="left">Properties</TooltipContent>
        </Tooltip>
      </aside>
    );
  }

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-panel">
      {/* Tab header */}
      <div className="flex h-10 shrink-0 items-stretch border-b border-border">
        <button
          type="button"
          onClick={() => setView("properties")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider transition",
            view === "properties"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Edit3 className="h-3 w-3" />
          Properties
        </button>
        <button
          type="button"
          onClick={() => setView("history")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider transition",
            view === "history"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Clock className="h-3 w-3" />
          History
          {snapshots.length > 0 && (
            <span className="ml-0.5 rounded-full bg-primary/20 px-1.5 py-0.5 text-[9px] text-primary">
              {snapshots.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setView("exports")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider transition",
            view === "exports"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Download className="h-3 w-3" />
          Exports
        </button>
        <button
          type="button"
          onClick={onToggle}
          className="flex w-8 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground transition border-l border-border"
          aria-label="Collapse panel"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Properties view */}
      {view === "properties" && (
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
                <Label className={cn("text-[10px] uppercase tracking-wider", nameError ? "text-danger" : "text-muted-foreground")}>
                  Table
                </Label>
                <Input
                  value={localName}
                  onChange={(e) => { setLocalName(e.target.value); setNameError(null); }}
                  onBlur={() => {
                    if (!localName.trim()) { setNameError("Table name is required"); return; }
                    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(localName.trim())) {
                      setNameError("Use letters, digits, underscores; must not start with a digit");
                      return;
                    }
                    setNameError(null);
                    updateTable.mutate({ id: table.id, name: localName.trim() });
                  }}
                  className={cn("mt-1 font-mono text-xs", nameError && "border-danger/60 focus-visible:ring-danger/40")}
                />
                {nameError && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-danger">
                    <XCircle className="h-3 w-3 shrink-0" />
                    {nameError}
                  </p>
                )}
              </div>
              <div>
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Display Name</Label>
                <Input
                  value={localDisplayName}
                  onChange={(e) => setLocalDisplayName(e.target.value)}
                  onBlur={() => updateTable.mutate({ id: table.id, displayName: localDisplayName })}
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
      )}

      {/* Exports view */}
      {view === "exports" && (
        <div className="flex-1 overflow-y-auto">
          <ExportHistory schemaId={schema.id} />
        </div>
      )}

      {/* History view */}
      {view === "history" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Current version indicator */}
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Current
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold">{schema.name}</div>
            </div>
            <Badge variant="secondary" className="font-mono text-[9px]">
              v{schema.version}
            </Badge>
          </div>

          <div className="flex-1 overflow-y-auto">
            {snapshots.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
                <Clock className="h-6 w-6 text-muted-foreground/40" />
                <p className="text-xs text-muted-foreground">
                  No snapshots yet. Edits are recorded automatically.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border/60">
                {[...snapshots].reverse().map((snap, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-panel-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-medium">{snap.name}</span>
                        <Badge variant="secondary" className="font-mono text-[9px]">
                          v{snap.version}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {formatDistanceToNow(new Date(snap.updatedAt), { addSuffix: true })} ·{" "}
                        {snap.tables.length} tables
                      </div>
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => replaceSchema.mutate(snap)}
                          disabled={replaceSchema.isPending}
                          className="shrink-0 rounded border border-border bg-panel-2 px-2 py-1 text-[10px] text-muted-foreground transition hover:border-primary/60 hover:text-primary disabled:opacity-50"
                        >
                          Restore
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="left">Restore this snapshot</TooltipContent>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
