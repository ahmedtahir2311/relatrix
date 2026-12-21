"use client";

import { use, useState } from "react";
import { GitBranch, Play, Redo2, ShieldCheck, Terminal, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ColumnForm } from "@/features/schemas/components/column-form";
import { GenerationDrawer } from "@/features/generation/components/generation-drawer";
import { MigrationDrawer } from "@/features/migration/components/migration-drawer";
import { SqlDrawer } from "@/features/schemas/components/sql-drawer";
import { PropertyPanel } from "@/features/schemas/components/property-panel";
import { SchemaCanvas } from "@/features/schemas/components/schema-canvas";
import { ReactFlowProvider } from "reactflow";
import { TablePanel } from "@/features/schemas/components/table-panel";
import { ValidationBar } from "@/features/schemas/components/validation-bar";
import {
  useCreateTable,
  useDeleteColumn,
  useDeleteRelationship,
  useDeleteTable,
  useSchema,
  useValidateSchema,
} from "@/features/schemas/hooks/use-schemas";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useSchemaHistory } from "@/features/schemas/hooks/use-schema-history";
import { useSchemaEditorStore } from "@/features/schemas/stores/schema.store";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";

interface Props {
  params: Promise<{ id: string }>;
}

export default function SchemaEditorPage({ params }: Props): React.ReactElement {
  const { id } = use(params);
  const schema = useSchema(id);
  const validate = useValidateSchema(id);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [migrateOpen, setMigrateOpen] = useState(false);
  const [sqlOpen, setSqlOpen] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const selTableId = useSchemaEditorStore((s) => s.selectedTableId);
  const selColumnId = useSchemaEditorStore((s) => s.selectedColumnId);
  const selRelId = useSchemaEditorStore((s) => s.selectedRelationshipId);
  const clearSelection = useSchemaEditorStore((s) => s.clearSelection);

  const deleteTable = useDeleteTable(id);
  const deleteColumn = useDeleteColumn(id);
  const deleteRelationship = useDeleteRelationship(id);
  const createTable = useCreateTable(id);
  const history = useSchemaHistory(schema.data);

  const handleDelete = (): void => {
    if (selColumnId && selTableId) {
      const col = schema.data?.tables.flatMap((t) => t.columns).find((c) => c.id === selColumnId);
      deleteColumn.mutate(selColumnId);
      toast.success(`Column "${col?.name ?? selColumnId}" deleted`, {
        action: { label: "Undo", onClick: () => history.undo() },
      });
    } else if (selRelId) {
      deleteRelationship.mutate(selRelId);
      toast.success("Relationship deleted", {
        action: { label: "Undo", onClick: () => history.undo() },
      });
    } else if (selTableId) {
      const tbl = schema.data?.tables.find((t) => t.id === selTableId);
      deleteTable.mutate(selTableId);
      toast.success(`Table "${tbl?.name ?? selTableId}" deleted`, {
        action: { label: "Undo", onClick: () => history.undo() },
      });
    }
  };

  useKeyboardShortcuts([
    { combo: "mod+.", handler: () => setLeftCollapsed((c) => !c) },
    { combo: "mod+enter", handler: () => { setDrawerOpen((o) => !o); setMigrateOpen(false); setSqlOpen(false); } },
    { combo: "mod+s", handler: () => toast.success("All edits saved (auto-save is on)") },
    { combo: "delete", handler: handleDelete },
    { combo: "backspace", handler: handleDelete },
    {
      combo: "escape",
      handler: () => clearSelection(),
    },
    {
      combo: "mod+z",
      handler: () => history.undo(),
    },
    {
      combo: "mod+shift+z",
      handler: () => history.redo(),
    },
    {
      combo: "mod+d",
      handler: () => {
        if (!schema.data) return;
        const t = schema.data.tables.find((x) => x.id === selTableId);
        if (!t) return;
        createTable.mutate({
          name: `${t.name}_copy`,
          displayName: `${t.displayName} (copy)`,
          color: t.color,
          positionX: t.positionX + 60,
          positionY: t.positionY + 60,
        });
      },
    },
  ]);

  if (schema.isLoading || !schema.data) {
    return <LoadingSpinner fullscreen label="Loading schema" />;
  }

  const onValidate = async (): Promise<void> => {
    try {
      const r = await validate.mutateAsync();
      if (r.valid) toast.success("Schema valid", { description: "All constraints check out" });
      else
        toast.error(`${r.issues.filter((i) => i.level === "error").length} errors`, {
          description: r.issues[0]?.message,
        });
    } catch (err) {
      toast.error("Validation failed", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <ErrorBoundary>
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex h-12 items-center justify-between border-b border-border bg-panel/60 px-4">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-semibold">{schema.data.name}</span>
            {schema.data.description && (
              <span className="text-xs text-muted-foreground">· {schema.data.description}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <TooltipIconButton
              icon={<Undo2 className="h-3.5 w-3.5" />}
              label="Undo (⌘Z)"
              onClick={history.undo}
              disabled={!history.canUndo || history.pending}
            />
            <TooltipIconButton
              icon={<Redo2 className="h-3.5 w-3.5" />}
              label="Redo (⇧⌘Z)"
              onClick={history.redo}
              disabled={!history.canRedo || history.pending}
            />
            <span className="mx-1 h-4 w-px bg-border" />
            <Button size="sm" variant="ghost" onClick={onValidate} disabled={validate.isPending}>
              <ShieldCheck className="mr-2 h-3.5 w-3.5" />
              Validate
            </Button>
            <Button
              size="sm"
              variant={migrateOpen ? "secondary" : "ghost"}
              onClick={() => { setMigrateOpen((o) => !o); setDrawerOpen(false); }}
            >
              <GitBranch className="mr-2 h-3.5 w-3.5" />
              Migrate
            </Button>
            <Button
              size="sm"
              variant={sqlOpen ? "secondary" : "ghost"}
              onClick={() => { setSqlOpen((o) => !o); setDrawerOpen(false); setMigrateOpen(false); }}
            >
              <Terminal className="mr-2 h-3.5 w-3.5" />
              SQL
            </Button>
            <Button
              size="sm"
              onClick={() => { setDrawerOpen((o) => !o); setMigrateOpen(false); setSqlOpen(false); }}
              variant={drawerOpen ? "secondary" : "default"}
            >
              <Play className="mr-2 h-3.5 w-3.5" />
              Generate
            </Button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <TablePanel
            schema={schema.data}
            onUndo={history.undo}
            collapsed={leftCollapsed}
            onToggle={() => setLeftCollapsed((c) => !c)}
          />

          <div className="relative flex flex-1 flex-col overflow-hidden">
            <ReactFlowProvider>
              <SchemaCanvas schema={schema.data} />
            </ReactFlowProvider>
            <SqlDrawer
              open={sqlOpen}
              onClose={() => setSqlOpen(false)}
              schema={schema.data}
            />
            <GenerationDrawer
              schema={schema.data}
              open={drawerOpen}
              onClose={() => setDrawerOpen(false)}
            />
            <MigrationDrawer
              schema={schema.data}
              open={migrateOpen}
              onClose={() => setMigrateOpen(false)}
            />
            <ValidationBar schema={schema.data} />
          </div>

          <PropertyPanel
            schema={schema.data}
            collapsed={rightCollapsed}
            onToggle={() => setRightCollapsed((c) => !c)}
          />
        </div>

        <ColumnForm schema={schema.data} />
      </div>
    </ErrorBoundary>
  );
}
