"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useState } from "react";
import { GitBranch, History, Play, Redo2, ShieldCheck, Terminal, Undo2 } from "lucide-react";
import { ReactFlowProvider } from "reactflow";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import {
  ColumnForm,
  freeCopyName,
  PropertyPanel,
  SchemaCanvas,
  SqlDrawer,
  TablePanel,
  useCreateTable,
  useSchema,
  useSchemaDeletion,
  useSchemaEditorStore,
  useSchemaHistory,
  useValidateSchema,
  ValidationBar,
  VersionsDrawer,
} from "@/features/schemas";
import { GenerationDrawer } from "@/features/generation";
import { useSlowTables } from "@/features/lab";
import { MigrationDrawer } from "@/features/migration";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { plural } from "@/lib/utils";

interface Props {
  params: Promise<{ id: string }>;
}

type Drawer = "generate" | "migrate" | "sql" | "versions";
type SidePanel = "tables" | "properties";

/** Tailwind's lg. Below it the side panels lie over the canvas, so they start closed, one at a time. */
function isWide(): boolean {
  return typeof window === "undefined" || window.matchMedia("(min-width: 1024px)").matches;
}

export default function SchemaEditorPage({ params }: Props): React.ReactElement {
  const { id } = use(params);
  const startPanel = useSearchParams().get("panel");
  const schema = useSchema(id);
  const validate = useValidateSchema(id);
  const [drawer, setDrawer] = useState<Drawer | null>(startPanel === "generate" ? "generate" : null);
  const [panels, setPanels] = useState<Record<SidePanel, boolean>>(() => ({ tables: isWide(), properties: isWide() }));

  const selTableId = useSchemaEditorStore((s) => s.selectedTableId);
  const selColumnId = useSchemaEditorStore((s) => s.selectedColumnId);
  const selRelId = useSchemaEditorStore((s) => s.selectedRelationshipId);
  const clearSelection = useSchemaEditorStore((s) => s.clearSelection);

  const slowTableIds = useSlowTables(id);
  const createTable = useCreateTable(id);
  const history = useSchemaHistory(schema.data);
  const { deleteTable, deleteColumn, deleteRelationship } = useSchemaDeletion(schema.data, history.undo);

  const toggleDrawer = (name: Drawer): void => setDrawer((open) => (open === name ? null : name));
  const togglePanel = (name: SidePanel): void =>
    setPanels((open) =>
      isWide() ? { ...open, [name]: !open[name] } : { tables: false, properties: false, [name]: !open[name] },
    );

  const deleteSelection = (): void => {
    if (selColumnId) deleteColumn(selColumnId);
    else if (selRelId) deleteRelationship(selRelId);
    else if (selTableId) deleteTable(selTableId);
    else return;
    clearSelection();
  };

  const duplicateTable = (): void => {
    const table = schema.data?.tables.find((t) => t.id === selTableId);
    if (!table) return;
    createTable.mutate({
      name: freeCopyName(table.name, schema.data?.tables ?? []),
      displayName: `${table.displayName} (copy)`,
      color: table.color,
      positionX: table.positionX + 60,
      positionY: table.positionY + 60,
      // Relationships aren't copied, so nothing in the copy is a foreign key
      columns: table.columns.map((c) => ({
        name: c.name,
        dataType: c.dataType,
        isPrimaryKey: c.isPrimaryKey,
        isNullable: c.isNullable,
        isUnique: c.isUnique,
        isForeignKey: false,
        defaultValue: c.defaultValue,
        fakerProvider: c.fakerProvider,
        position: c.position,
      })),
    });
  };

  useKeyboardShortcuts([
    { combo: "mod+enter", handler: () => toggleDrawer("generate") },
    // Stops the browser's "save page" dialog; every edit is saved as it's made
    { combo: "mod+s", handler: () => toast.info("Edits save automatically") },
    { combo: "delete", handler: deleteSelection },
    { combo: "backspace", handler: deleteSelection },
    { combo: "escape", handler: () => (drawer ? setDrawer(null) : clearSelection()) },
    { combo: "mod+z", handler: () => history.undo() },
    { combo: "mod+shift+z", handler: () => history.redo() },
    { combo: "mod+d", handler: duplicateTable },
  ]);

  if (schema.isError && !schema.data) {
    return (
      <div className="flex-1 p-4 sm:p-6 lg:p-8">
        <ErrorState
          title="Couldn’t open this schema"
          error={schema.error}
          onRetry={() => void schema.refetch()}
          retrying={schema.isFetching}
          action={<Button asChild size="sm" variant="ghost"><Link href="/schemas">All schemas</Link></Button>}
        />
      </div>
    );
  }
  if (!schema.data) return <LoadingSpinner fullscreen label="Loading schema" />;

  const onValidate = async (): Promise<void> => {
    try {
      const { valid, issues } = await validate.mutateAsync();
      if (valid) toast.success("The schema is valid");
      else {
        const errors = issues.filter((i) => i.level === "error");
        toast.error(`Found ${plural(errors.length, "error")}`, { description: errors[0]?.message });
      }
    } catch (err) {
      toast.error("Couldn’t validate the schema", { description: (err as Error).message });
    }
  };

  return (
    <ErrorBoundary>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-panel px-3 sm:px-4">
          <div className="flex min-w-0 items-baseline gap-3">
            <h1 translate="no" className="truncate font-mono text-sm font-semibold">{schema.data.name}</h1>
            {schema.data.description && (
              <p className="hidden min-w-0 truncate text-xs text-muted-foreground xl:block">{schema.data.description}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <TooltipIconButton
              icon={<Undo2 />}
              label="Undo (Ctrl/⌘ Z)"
              onClick={history.undo}
              disabled={!history.canUndo || history.pending}
            />
            <TooltipIconButton
              icon={<Redo2 />}
              label="Redo (Ctrl/⌘ Shift Z)"
              onClick={history.redo}
              disabled={!history.canRedo || history.pending}
            />
            <Button variant="ghost" onClick={() => void onValidate()} disabled={validate.isPending} aria-label="Validate">
              <ShieldCheck aria-hidden="true" />
              <span className="hidden lg:inline">Validate</span>
            </Button>
            <Button
              variant={drawer === "versions" ? "secondary" : "ghost"}
              aria-expanded={drawer === "versions"}
              aria-label="Versions"
              onClick={() => toggleDrawer("versions")}
            >
              <History aria-hidden="true" />
              <span className="hidden lg:inline">Versions</span>
            </Button>
            <Button
              variant={drawer === "migrate" ? "secondary" : "ghost"}
              aria-expanded={drawer === "migrate"}
              aria-label="Migrate"
              onClick={() => toggleDrawer("migrate")}
            >
              <GitBranch aria-hidden="true" />
              <span className="hidden lg:inline">Migrate</span>
            </Button>
            <Button
              variant={drawer === "sql" ? "secondary" : "ghost"}
              aria-expanded={drawer === "sql"}
              aria-label="SQL"
              onClick={() => toggleDrawer("sql")}
            >
              <Terminal aria-hidden="true" />
              <span className="hidden lg:inline">SQL</span>
            </Button>
            <Button aria-expanded={drawer === "generate"} aria-label="Generate" onClick={() => toggleDrawer("generate")}>
              <Play aria-hidden="true" />
              <span className="hidden sm:inline">Generate</span>
            </Button>
          </div>
        </div>

        {/* clip, not hidden: focusing a field in a drawer that is still sliding in would scroll a hidden one */}
        <div className="relative flex min-h-0 flex-1 overflow-clip">
          <TablePanel
            schema={schema.data}
            onUndo={history.undo}
            collapsed={!panels.tables}
            onToggle={() => togglePanel("tables")}
          />
          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
            <ReactFlowProvider>
              <SchemaCanvas schema={schema.data} onUndo={history.undo} slowTableIds={slowTableIds} />
            </ReactFlowProvider>
            <ValidationBar schema={schema.data} />
            <SqlDrawer open={drawer === "sql"} onClose={() => setDrawer(null)} schema={schema.data} />
          </div>
          <PropertyPanel
            schema={schema.data}
            collapsed={!panels.properties}
            onToggle={() => togglePanel("properties")}
          />
          {/* Over the side panels too, so the forms get their full width */}
          <GenerationDrawer schema={schema.data} open={drawer === "generate"} onClose={() => setDrawer(null)} />
          <VersionsDrawer schema={schema.data} open={drawer === "versions"} onClose={() => setDrawer(null)} />
          <MigrationDrawer schema={schema.data} open={drawer === "migrate"} onClose={() => setDrawer(null)} />
        </div>

        <ColumnForm schema={schema.data} />
      </div>
    </ErrorBoundary>
  );
}
