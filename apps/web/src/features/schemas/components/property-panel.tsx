"use client";

import { useState } from "react";
import { PanelRightClose } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { cn, formatRelative, plural } from "@/lib/utils";
import { useReplaceSchema, useUpdateRelationship, useUpdateTable } from "../hooks/use-schemas";
import { MAX_CHILDREN, TABLE_COLOR_NAMES, TABLE_COLORS } from "../lib/constants";
import { useHistoryStore } from "../stores/history.store";
import { useSchemaEditorStore } from "../stores/schema.store";
import { NameInput } from "./name-input";
import { PanelRail } from "./panel-rail";
import { OnDeleteOptions, RelationshipTypeOptions } from "./relationship-options";
import { ColumnIcon } from "./table-panel";
import type { OnDeleteAction, Relationship, RelationshipType, Schema, Table } from "@relatrix/contracts";

const EMPTY_SNAPSHOTS: Schema[] = [];

interface Props {
  schema: Schema;
  collapsed: boolean;
  onToggle: () => void;
}

export function PropertyPanel({ schema, collapsed, onToggle }: Props): React.ReactElement {
  const [view, setView] = useState("properties");
  const tableId = useSchemaEditorStore((s) => s.selectedTableId);
  const relId = useSchemaEditorStore((s) => s.selectedRelationshipId);
  const snapshots = useHistoryStore((s) => s.bySchemaId[schema.id]?.past ?? EMPTY_SNAPSHOTS);

  const table = schema.tables.find((t) => t.id === tableId);
  const rel = schema.relationships.find((r) => r.id === relId);

  if (collapsed) {
    return <PanelRail side="right" label="Properties" openLabel="Show properties" onOpen={onToggle} />;
  }

  return (
    <aside
      aria-label="Properties"
      className="flex w-72 shrink-0 flex-col border-l border-border bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:shadow-2xl xl:w-80"
    >
      <Tabs value={view} onValueChange={setView} className="min-h-0 flex-1 gap-0">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-2">
          <TabsList variant="line" className="h-full">
            <TabsTrigger value="properties" className="px-2 text-[13px]">Properties</TabsTrigger>
            <TabsTrigger value="history" className="px-2 text-[13px]">
              History
              {snapshots.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{snapshots.length}</span>}
            </TabsTrigger>
          </TabsList>
          <TooltipIconButton icon={<PanelRightClose />} label="Hide properties" side="left" onClick={onToggle} />
        </div>

        <TabsContent value="properties" className="overflow-y-auto overscroll-contain p-4">
          {table ? (
            <TableProperties key={table.id} schemaId={schema.id} table={table} />
          ) : rel ? (
            <RelationshipProperties key={rel.id} schema={schema} rel={rel} />
          ) : (
            <p className="px-4 py-16 text-center text-[13px] text-pretty text-muted-foreground">
              Select a table or relationship to edit its properties.
            </p>
          )}
        </TabsContent>

        <TabsContent value="history" className="overflow-y-auto overscroll-contain">
          <History schema={schema} snapshots={snapshots} />
        </TabsContent>
      </Tabs>
    </aside>
  );
}

function TableProperties({ schemaId, table }: { schemaId: string; table: Table }): React.ReactElement {
  const update = useUpdateTable(schemaId);
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);

  return (
    <div className="space-y-5">
      <NameInput
        identifier
        label="Table name"
        value={table.name}
        onCommit={(name) => update.mutate({ id: table.id, name })}
      />
      <NameInput
        label="Display name"
        value={table.displayName}
        onCommit={(displayName) => update.mutate({ id: table.id, displayName })}
      />
      <div role="group" aria-label="Color">
        <p className="mb-2 text-xs font-medium">Color</p>
        <div className="flex flex-wrap gap-2">
          {TABLE_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              title={TABLE_COLOR_NAMES[color]}
              aria-label={TABLE_COLOR_NAMES[color]}
              aria-pressed={table.color === color}
              onClick={() => update.mutate({ id: table.id, color })}
              className={cn(
                "size-6 rounded-md ring-offset-2 ring-offset-panel",
                table.color === color && "ring-2 ring-foreground",
              )}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-1 text-xs font-medium">
          Columns <span className="font-normal text-muted-foreground tabular-nums">{table.columns.length}</span>
        </h3>
        <ul className="-mx-2">
          {table.columns.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => selectColumn(table.id, c.id)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-panel-2"
              >
                <ColumnIcon isPrimaryKey={c.isPrimaryKey} isForeignKey={c.isForeignKey} />
                <span translate="no" title={c.name} className="truncate font-mono text-xs">{c.name}</span>
                <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{c.dataType}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RelationshipProperties({ schema, rel }: { schema: Schema; rel: Relationship }): React.ReactElement {
  const update = useUpdateRelationship(schema.id);
  const nameOf = (tableId: string, columnId: string): string => {
    const table = schema.tables.find((t) => t.id === tableId);
    return `${table?.name ?? "?"}.${table?.columns.find((c) => c.id === columnId)?.name ?? "?"}`;
  };

  return (
    <div className="space-y-5">
      <p className="text-[13px] leading-6 break-words text-muted-foreground">
        <span translate="no" className="font-mono text-xs text-foreground">{nameOf(rel.sourceTableId, rel.sourceColumnId)}</span>
        {" references "}
        <span translate="no" className="font-mono text-xs text-foreground">{nameOf(rel.targetTableId, rel.targetColumnId)}</span>
      </p>
      <Field label="Type" info="relationshipType">
        <Select
          value={rel.relationshipType}
          onValueChange={(v) => update.mutate({ id: rel.id, relationshipType: v as RelationshipType })}
        >
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent><RelationshipTypeOptions /></SelectContent>
        </Select>
      </Field>
      {rel.relationshipType !== "ONE_TO_ONE" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Min children">
            <NumberInput
              value={rel.minCardinality}
              min={0}
              max={rel.maxCardinality}
              onCommit={(minCardinality) => update.mutate({ id: rel.id, minCardinality })}
            />
          </Field>
          <Field label="Max children" info="children">
            <NumberInput
              value={rel.maxCardinality}
              min={Math.max(1, rel.minCardinality)}
              max={MAX_CHILDREN}
              onCommit={(maxCardinality) => update.mutate({ id: rel.id, maxCardinality })}
            />
          </Field>
        </div>
      )}
      <Field label="On delete" info="onDelete">
        <Select value={rel.onDelete} onValueChange={(v) => update.mutate({ id: rel.id, onDelete: v as OnDeleteAction })}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent><OnDeleteOptions /></SelectContent>
        </Select>
      </Field>
    </div>
  );
}

function History({ schema, snapshots }: { schema: Schema; snapshots: Schema[] }): React.ReactElement {
  const replace = useReplaceSchema(schema.id);
  return (
    <>
      <div className="flex items-center justify-between border-b border-border px-4 py-3 text-[13px]">
        <span>Current version</span>
        <Badge variant="secondary" className="tabular-nums">v{schema.version}</Badge>
      </div>
      {snapshots.length === 0 ? (
        <p className="px-8 py-16 text-center text-[13px] text-pretty text-muted-foreground">
          Edits you make in this session are recorded here, so you can go back to them.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {snapshots.toReversed().map((snapshot, i) => (
            <li key={snapshots.length - i} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="text-[13px] tabular-nums">Version {snapshot.version}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatRelative(snapshot.updatedAt)}, {plural(snapshot.tables.length, "table")}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                aria-label={`Restore version ${snapshot.version}`}
                disabled={replace.isPending}
                onClick={() => replace.mutate(snapshot)}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
