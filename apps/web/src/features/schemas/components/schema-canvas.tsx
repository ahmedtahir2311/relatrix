"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
} from "reactflow";
import { Database, LayoutGrid } from "lucide-react";
import { useCreateColumn, useCreateTable, useReplaceSchema, useUpdateTable } from "../hooks/use-schemas";
import { useSchemaEditorStore } from "../stores/schema.store";
import { useGenerationStore } from "@/features/generation/stores/generation.store";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { cn } from "@/lib/utils";
import { TableNode, type TableNodeData } from "./table-node";
import { RelationshipEdge, type RelationshipEdgeData } from "./relationship-edge";
import { RelationshipDialog, type RelationshipDraft } from "./relationship-dialog";
import type {
  Relationship,
  Schema,
  Table,
} from "@relatrix/contracts";

const nodeTypes = { table: TableNode };
const edgeTypes = { relationship: RelationshipEdge };

// ---------------------------------------------------------------------------
// Hierarchical layout — no external dependency
// ---------------------------------------------------------------------------
function computeLayout(
  tables: Table[],
  relationships: Relationship[],
): Record<string, { x: number; y: number }> {
  if (tables.length === 0) return {};

  const NODE_WIDTH = 260;
  const COL_GAP_X = 80;
  const ROW_GAP_Y = 60;
  const HEADER_H = 72; // header + footer row
  const COL_H = 28;
  const nodeH = (t: Table) => HEADER_H + t.columns.length * COL_H;

  // Build directed adjacency (FK parent → child). source holds the FK
  // (child, "many" side), target is referenced (parent, "one" side) — see
  // lib/schema-validation.ts for the full convention writeup.
  const children = new Map<string, Set<string>>();
  tables.forEach((t) => children.set(t.id, new Set()));
  relationships.forEach((r) => {
    if (tables.some((t) => t.id === r.sourceTableId) && tables.some((t) => t.id === r.targetTableId)) {
      children.get(r.targetTableId)?.add(r.sourceTableId);
    }
  });

  // Longest-path ranking (DFS, ignores back-edges to handle cycles)
  const rank = new Map<string, number>();
  const visiting = new Set<string>();
  const dfs = (id: string, depth: number): void => {
    if (visiting.has(id)) return;
    visiting.add(id);
    rank.set(id, Math.max(rank.get(id) ?? 0, depth));
    for (const child of children.get(id) ?? []) dfs(child, depth + 1);
    visiting.delete(id);
  };

  const hasParent = new Set(relationships.map((r) => r.sourceTableId));
  const roots = tables.filter((t) => !hasParent.has(t.id));
  (roots.length > 0 ? roots : [tables[0]]).forEach((t) => dfs(t.id, 0));
  tables.forEach((t) => { if (!rank.has(t.id)) rank.set(t.id, 0); });

  // Group by rank
  const maxRank = Math.max(...Array.from(rank.values()), 0);
  const byRank: string[][] = Array.from({ length: maxRank + 1 }, () => []);
  tables.forEach((t) => byRank[rank.get(t.id) ?? 0].push(t.id));
  byRank.forEach((col) => col.sort());

  // Assign positions
  const positions: Record<string, { x: number; y: number }> = {};
  let x = 0;
  for (const ids of byRank) {
    if (ids.length === 0) continue;
    let y = 0;
    for (const id of ids) {
      positions[id] = { x, y };
      const t = tables.find((tbl) => tbl.id === id)!;
      y += nodeH(t) + ROW_GAP_Y;
    }
    x += NODE_WIDTH + COL_GAP_X;
  }
  return positions;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
interface CanvasProps {
  schema: Schema;
}

export function SchemaCanvas({ schema }: CanvasProps): React.ReactElement {
  const { fitView, project } = useReactFlow();

  const selectedTableId = useSchemaEditorStore((s) => s.selectedTableId);
  const stagePosition = useSchemaEditorStore((s) => s.stagePosition);
  const pendingPositions = useSchemaEditorStore((s) => s.pendingTablePositions);
  const selectRelationship = useSchemaEditorStore((s) => s.selectRelationship);
  const clearSelection = useSchemaEditorStore((s) => s.clearSelection);

  const updateTable = useUpdateTable(schema.id);
  const createColumn = useCreateColumn(schema.id);
  const createTable = useCreateTable(schema.id);
  const replaceSchema = useReplaceSchema(schema.id);

  const rowCounts = useGenerationStore((s) => s.tableRowCounts);
  const setRowCount = useGenerationStore((s) => s.setTableRowCount);

  // Relationship dialog draft
  const [draft, setDraft] = useState<RelationshipDraft | null>(null);

  // ── "T" inline table creation prompt ──────────────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null);
  const cursorScreenRef = useRef({ x: 200, y: 200 });

  const [prompt, setPrompt] = useState<{
    screenX: number;
    screenY: number;
    flowX: number;
    flowY: number;
  } | null>(null);
  const [promptName, setPromptName] = useState("");

  const onContainerMouseMove = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    cursorScreenRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const openPrompt = useCallback((): void => {
    if (prompt) return;
    const { x: sx, y: sy } = cursorScreenRef.current;
    const flow = project({ x: sx, y: sy });
    setPromptName("");
    setPrompt({ screenX: sx, screenY: sy, flowX: flow.x, flowY: flow.y });
  }, [prompt, project]);

  const confirmCreate = useCallback((): void => {
    if (!prompt) return;
    const name = promptName.trim() || `table_${schema.tables.length + 1}`;
    createTable.mutate({ name, positionX: prompt.flowX, positionY: prompt.flowY });
    setPrompt(null);
  }, [prompt, promptName, schema.tables.length, createTable]);

  useKeyboardShortcuts([
    {
      combo: "t",
      handler: openPrompt,
    },
  ]);

  // ── Auto-layout ────────────────────────────────────────────────────────────
  const onAutoLayout = useCallback((): void => {
    const positions = computeLayout(schema.tables, schema.relationships);
    const updatedTables = schema.tables.map((t) => ({
      ...t,
      positionX: positions[t.id]?.x ?? t.positionX,
      positionY: positions[t.id]?.y ?? t.positionY,
    }));
    replaceSchema.mutate(
      { ...schema, tables: updatedTables },
      { onSuccess: () => setTimeout(() => fitView({ padding: 0.15 }), 60) },
    );
  }, [schema, replaceSchema, fitView]);

  // ── ReactFlow nodes / edges ────────────────────────────────────────────────
  const nodes: Node<TableNodeData>[] = useMemo(
    () =>
      schema.tables.map((t) => {
        const pending = pendingPositions[t.id];
        return {
          id: t.id,
          type: "table",
          position: pending ?? { x: t.positionX, y: t.positionY },
          data: {
            table: t,
            selected: t.id === selectedTableId,
            rowCount: rowCounts[t.id] ?? 100,
            onRowCountChange: (n: number) => setRowCount(t.id, n),
            onAddColumn: (payload) =>
              createColumn.mutate({ tableId: t.id, isNullable: true, ...payload }),
          },
        };
      }),
    // createColumn (the useMutation result) is not referentially stable
    // across renders, but createColumn.mutate is (TanStack Query guarantees
    // mutate/mutateAsync are stable) — depending on the whole object here
    // would recompute every node on every render for no reason.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schema.tables, selectedTableId, pendingPositions, rowCounts, setRowCount, createColumn.mutate],
  );

  const edges: Edge<RelationshipEdgeData>[] = useMemo(
    () =>
      schema.relationships.map((r) => ({
        id: r.id,
        source: r.sourceTableId,
        target: r.targetTableId,
        sourceHandle: `${r.sourceColumnId}-s`,
        targetHandle: `${r.targetColumnId}-t`,
        type: "relationship",
        data: { relationship: r, schemaId: schema.id },
      })),
    [schema.relationships, schema.id],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      applyNodeChanges(changes, nodes);
      changes.forEach((ch) => {
        if (ch.type === "position" && ch.position) {
          stagePosition(ch.id, ch.position.x, ch.position.y);
          if (ch.dragging === false) {
            updateTable.mutate({ id: ch.id, positionX: ch.position.x, positionY: ch.position.y });
          }
        }
      });
    },
    [nodes, stagePosition, updateTable],
  );

  const onEdgeClick = useCallback(
    (_e: React.MouseEvent, edge: Edge) => selectRelationship(edge.id),
    [selectRelationship],
  );

  const onPaneClick = useCallback(() => {
    clearSelection();
    setPrompt(null);
  }, [clearSelection]);

  const onConnect = useCallback((conn: Connection) => {
    if (!conn.source || !conn.target || !conn.sourceHandle || !conn.targetHandle) return;
    setDraft({
      sourceTableId: conn.source,
      sourceColumnId: conn.sourceHandle.replace(/-s$/, ""),
      targetTableId: conn.target,
      targetColumnId: conn.targetHandle.replace(/-t$/, ""),
    });
  }, []);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div
      ref={containerRef}
      className="relative flex-1 bg-background"
      onMouseMove={onContainerMouseMove}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onEdgeClick={onEdgeClick}
        onPaneClick={onPaneClick}
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#232836" />
        <Controls position="bottom-right" showInteractive={false} />
        <MiniMap
          nodeColor="#1a1f2c"
          nodeStrokeColor="#6366f1"
          maskColor="rgba(11,13,18,0.6)"
          pannable
          zoomable
        />
      </ReactFlow>

      {/* Empty state */}
      {schema.tables.length === 0 && !prompt && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-panel/90 p-8 text-center backdrop-blur-sm">
            <Database className="h-10 w-10 text-primary/40" />
            <div>
              <p className="text-sm font-semibold">No tables yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Press{" "}
                <kbd className="rounded border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-[10px]">
                  T
                </kbd>{" "}
                or click <strong className="text-foreground">+</strong> in the sidebar to add your
                first table.
              </p>
            </div>
            <div className="flex gap-3 opacity-25">
              {["users", "orders", "products"].map((name) => (
                <div key={name} className="w-20 rounded border border-border bg-panel-2 p-2">
                  <div className="mb-1.5 h-1.5 w-10 rounded-full bg-primary/60" />
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="mb-1 h-1 w-full rounded-full bg-muted-foreground/40" />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Auto-arrange button */}
      <div className="absolute right-4 top-4 z-10">
        <TooltipIconButton
          icon={<LayoutGrid className="h-3.5 w-3.5" />}
          label="Auto-arrange tables"
          onClick={onAutoLayout}
          disabled={replaceSchema.isPending || schema.tables.length < 2}
          variant="outline"
          className="h-8 w-8 border-border bg-panel/80 shadow-sm backdrop-blur hover:bg-panel-2"
        />
      </div>

      {/* Hint bar */}
      <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-border bg-panel/80 px-3 py-1.5 text-[10px] text-muted-foreground backdrop-blur">
        Press <kbd className="font-mono">T</kbd> to add a table · Drag column handles for FK links · Double-click a column to edit
      </div>

      {/* Inline table-creation prompt */}
      {prompt && (
        <div
          className="absolute z-50 overflow-hidden rounded-lg border border-primary bg-panel shadow-xl shadow-primary/20"
          style={{ left: prompt.screenX + 12, top: prompt.screenY + 12 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="border-b border-border px-3 py-1.5">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
              New Table
            </span>
          </div>
          <div className="p-2">
            <input
              autoFocus
              value={promptName}
              onChange={(e) => setPromptName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmCreate();
                }
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setPrompt(null);
                }
                e.stopPropagation();
              }}
              placeholder="table_name"
              className={cn(
                "w-44 rounded bg-panel-2 px-2 py-1.5 font-mono text-xs focus:outline-none",
                "ring-1 ring-primary/40 focus:ring-primary",
              )}
            />
          </div>
          <div className="border-t border-border px-3 py-1 text-[9px] text-muted-foreground">
            Enter to confirm · Esc to cancel
          </div>
        </div>
      )}

      <RelationshipDialog schema={schema} draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
