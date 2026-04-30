"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Play, Redo2, ShieldCheck, Sparkles, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ColumnForm } from "@/components/schema/column-form";
import { GenerationPanel } from "@/components/generation/generation-panel";
import { PropertyPanel } from "@/components/schema/property-panel";
import { SchemaCanvas } from "@/components/schema/schema-canvas";
import { TablePanel } from "@/components/schema/table-panel";
import { ValidationBar } from "@/components/schema/validation-bar";
import {
  useCreateTable,
  useDeleteColumn,
  useDeleteRelationship,
  useDeleteTable,
  useSchema,
  useValidateSchema,
} from "@/hooks/queries/use-schemas";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useSchemaHistory } from "@/hooks/use-schema-history";
import { useSchemaEditorStore } from "@/stores/schema.store";
import { useUiStore } from "@/stores/ui.store";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";

interface Props {
  params: Promise<{ id: string }>;
}

export default function SchemaEditorPage({ params }: Props): React.ReactElement {
  const { id } = use(params);
  const schema = useSchema(id);
  const validate = useValidateSchema(id);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const [tab, setTab] = useState<"canvas" | "generate">("canvas");

  const selTableId = useSchemaEditorStore((s) => s.selectedTableId);
  const selColumnId = useSchemaEditorStore((s) => s.selectedColumnId);
  const selRelId = useSchemaEditorStore((s) => s.selectedRelationshipId);
  const clearSelection = useSchemaEditorStore((s) => s.clearSelection);

  const deleteTable = useDeleteTable(id);
  const deleteColumn = useDeleteColumn(id);
  const deleteRelationship = useDeleteRelationship(id);
  const createTable = useCreateTable(id);
  const history = useSchemaHistory(schema.data);

  useKeyboardShortcuts([
    { combo: "mod+.", handler: () => toggleSidebar() },
    {
      combo: "mod+enter",
      handler: () => setTab("generate"),
    },
    {
      combo: "mod+s",
      handler: () => toast.success("All edits saved (auto-save is on)"),
    },
    {
      combo: "delete",
      handler: () => {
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
      },
    },
    {
      combo: "backspace",
      handler: () => {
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
      },
    },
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
            <Link href={`/schemas/${id}/generate`}>
              <Button size="sm">
                <Play className="mr-2 h-3.5 w-3.5" />
                Generate
              </Button>
            </Link>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <TablePanel schema={schema.data} onUndo={history.undo} />

          <div className="flex flex-1 flex-col overflow-hidden">
            <Tabs
              value={tab}
              onValueChange={(v) => setTab(v as "canvas" | "generate")}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <TabsList className="mx-3 mt-2 self-start">
                <TabsTrigger value="canvas" className="text-xs">
                  <Sparkles className="mr-1.5 h-3 w-3" />
                  Canvas
                </TabsTrigger>
                <TabsTrigger value="generate" className="text-xs">
                  Generate
                </TabsTrigger>
              </TabsList>
              <TabsContent value="canvas" className="flex flex-1 flex-col overflow-hidden">
                <SchemaCanvas schema={schema.data} />
              </TabsContent>
              <TabsContent value="generate" className="flex-1 overflow-y-auto p-6">
                <GenerationPanel schema={schema.data} />
              </TabsContent>
            </Tabs>
            <ValidationBar schema={schema.data} />
          </div>

          <PropertyPanel schema={schema.data} />
        </div>

        <ColumnForm schema={schema.data} />
      </div>
    </ErrorBoundary>
  );
}
