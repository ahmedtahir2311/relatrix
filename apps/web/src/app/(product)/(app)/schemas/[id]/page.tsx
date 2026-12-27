"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useState } from "react";
import { Bot, FileCode2, FlaskConical, GitBranch, History, Play, Redo2, ShieldCheck, Sparkles, Terminal, Undo2 } from "lucide-react";
import { ReactFlowProvider } from "reactflow";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GLOSSARY, type Term } from "@/lib/glossary";
import { HeaderTools } from "@/components/layout/header-tools";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Explained } from "@/components/ui/explained";
import { MoreMenu } from "@/components/ui/more-menu";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import {
  ColumnForm,
  ExportDialog,
  freeCopyName,
  PropertyPanel,
  SchemaCanvas,
  SqlDrawer,
  TablePanel,
  useCreateTable,
  useReplaceSchema,
  useSchema,
  useSchemaDeletion,
  useSchemaEditorStore,
  useSchemaHistory,
  useValidateSchema,
  ValidationBar,
  VersionsDrawer,
} from "@/features/schemas";
import { SuggestDrawer } from "@/features/assistant";
import { GenerationDrawer } from "@/features/generation";
import { useSlowTables } from "@/features/lab";
import { MigrationDrawer } from "@/features/migration";
import { ProposalsDrawer, useProposals } from "@/features/proposals";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { plural } from "@/lib/utils";

interface Props {
  params: Promise<{ id: string }>;
}

type Drawer = "generate" | "migrate" | "proposals" | "sql" | "suggest" | "versions";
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
  const [drawer, setDrawer] = useState<Drawer | null>(startPanel === "generate" || startPanel === "proposals" ? startPanel : null);
  /** The table whose rows the user asked for, when it was one. */
  const [generateFor, setGenerateFor] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [panels, setPanels] = useState<Record<SidePanel, boolean>>(() => ({ tables: isWide(), properties: isWide() }));

  const selTableId = useSchemaEditorStore((s) => s.selectedTableId);
  const selColumnId = useSchemaEditorStore((s) => s.selectedColumnId);
  const selRelId = useSchemaEditorStore((s) => s.selectedRelationshipId);
  const selectTable = useSchemaEditorStore((s) => s.selectTable);
  const clearSelection = useSchemaEditorStore((s) => s.clearSelection);

  const waiting = useProposals(id).data?.length ?? 0;
  const slowTableIds = useSlowTables(id);
  const createTable = useCreateTable(id);
  const replaceSchema = useReplaceSchema(id);
  const history = useSchemaHistory(schema.data);
  const { deleteTable, deleteColumn, deleteRelationship } = useSchemaDeletion(schema.data, history.undo);

  const toggleDrawer = (name: Drawer): void => {
    setGenerateFor(null);
    setDrawer((open) => (open === name ? null : name));
  };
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

  const duplicateTable = (tableId: string | null): void => {
    const table = schema.data?.tables.find((t) => t.id === tableId);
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
    { combo: "mod+d", handler: () => duplicateTable(selTableId) },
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

  const labHref = `/lab?schemaId=${id}`;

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
        <h1 translate="no" className="sr-only">{schema.data.name}</h1>
        <HeaderTools>
          <div role="toolbar" aria-label="Schema tools" className="flex flex-1 items-center gap-1">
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

            {/* Tools for the design itself. The rest are in the menu, and these too when there is no room */}
            <div className="flex items-center gap-1 border-l border-border pl-2 max-xl:hidden">
              <Explained term="sqlTool">
                <Button variant={drawer === "sql" ? "secondary" : "ghost"} aria-expanded={drawer === "sql"} onClick={() => toggleDrawer("sql")}>
                  <Terminal aria-hidden="true" />SQL
                </Button>
              </Explained>
              <Explained term="suggest">
                <Button variant={drawer === "suggest" ? "secondary" : "ghost"} aria-expanded={drawer === "suggest"} onClick={() => toggleDrawer("suggest")}>
                  <Sparkles aria-hidden="true" />Suggest
                </Button>
              </Explained>
              <Explained term="versions">
                <Button variant={drawer === "versions" ? "secondary" : "ghost"} aria-expanded={drawer === "versions"} onClick={() => toggleDrawer("versions")}>
                  <History aria-hidden="true" />Versions
                </Button>
              </Explained>
            </div>
            {/* Outside the menu, where a proposal that just came in would stay hidden */}
            {(waiting > 0 || drawer === "proposals") && (
              <Explained term="proposals">
                <Button variant={drawer === "proposals" ? "secondary" : "ghost"} className="text-brand" aria-label={`Proposals, ${waiting} waiting`} aria-expanded={drawer === "proposals"} onClick={() => toggleDrawer("proposals")}>
                  <Bot aria-hidden="true" /><span className="max-sm:hidden">Proposals</span><span className="tabular-nums">{waiting}</span>
                </Button>
              </Explained>
            )}
            <MoreMenu label="More tools">
              <DropdownMenuItem className="xl:hidden" onSelect={() => toggleDrawer("sql")}><Terminal aria-hidden="true" /><MenuText name="Edit with SQL" term="sqlTool" /></DropdownMenuItem>
              <DropdownMenuItem className="xl:hidden" onSelect={() => toggleDrawer("suggest")}><Sparkles aria-hidden="true" /><MenuText name="Suggest" term="suggest" /></DropdownMenuItem>
              <DropdownMenuItem className="xl:hidden" onSelect={() => toggleDrawer("versions")}><History aria-hidden="true" /><MenuText name="Versions" term="versions" /></DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void onValidate()} disabled={validate.isPending}><ShieldCheck aria-hidden="true" /><MenuText name="Validate" term="validate" /></DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setExporting(true)}><FileCode2 aria-hidden="true" /><MenuText name="Export" term="exportTool" /></DropdownMenuItem>
              <DropdownMenuItem asChild><Link href={labHref}><FlaskConical aria-hidden="true" /><MenuText name="Test in the Lab" term="labTool" /></Link></DropdownMenuItem>
            </MoreMenu>

            {/* What leaves the editor: the tables, and the rows */}
            <div className="ml-auto flex items-center gap-2 pl-2 xl:border-l xl:border-border">
              <Explained term="migrate">
                <Button variant={drawer === "migrate" ? "secondary" : "outline"} aria-expanded={drawer === "migrate"} onClick={() => toggleDrawer("migrate")}>
                  <GitBranch aria-hidden="true" /><span className="max-sm:sr-only">Migrate</span>
                </Button>
              </Explained>
              <Explained term="generate">
                <Button aria-expanded={drawer === "generate"} onClick={() => toggleDrawer("generate")}>
                  <Play aria-hidden="true" />Generate
                </Button>
              </Explained>
            </div>
          </div>
        </HeaderTools>

        {/* clip, not hidden: focusing a field in a drawer that is still sliding in would scroll a hidden one */}
        <div className="relative flex min-h-0 flex-1 overflow-clip">
          <TablePanel
            schema={schema.data}
            onUndo={history.undo}
            onDuplicate={duplicateTable}
            onGenerate={(tableId) => { setGenerateFor(tableId); setDrawer("generate"); }}
            onEdit={(tableId) => { selectTable(tableId); if (!panels.properties) togglePanel("properties"); }}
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
          <GenerationDrawer schema={schema.data} tableId={generateFor} open={drawer === "generate"} onClose={() => setDrawer(null)} />
          <SuggestDrawer schema={schema.data} open={drawer === "suggest"} onClose={() => setDrawer(null)} onApply={(next) => replaceSchema.mutateAsync(next)} />
          <ProposalsDrawer schema={schema.data} open={drawer === "proposals"} onClose={() => setDrawer(null)} onApply={(next) => replaceSchema.mutateAsync(next)} onUndo={history.undo} />
          <VersionsDrawer schema={schema.data} open={drawer === "versions"} onClose={() => setDrawer(null)} />
          <ExportDialog schema={schema.data} open={exporting} onOpenChange={setExporting} />
          <MigrationDrawer schema={schema.data} open={drawer === "migrate"} onClose={() => setDrawer(null)} />
        </div>

        <ColumnForm schema={schema.data} />
      </div>
    </ErrorBoundary>
  );
}

/** A tool in the menu, with what it does: touch screens show no tooltips. */
function MenuText({ name, term }: { name: string; term: Term }): React.ReactElement {
  return (
    <span className="py-0.5">
      <span className="block">{name}</span>
      <span className="block text-xs text-pretty text-muted-foreground">{GLOSSARY[term].text}</span>
    </span>
  );
}
