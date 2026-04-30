"use client";

import { useCallback, useMemo } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type NodeChange,
  applyNodeChanges,
  EdgeLabelRenderer,
  getBezierPath,
} from "reactflow";
import clsx from "clsx";
import { KeyRound, Link2 } from "lucide-react";
import { useSchemaStore } from "@/lib/store";
import type { Column, Relationship, RelationshipType, TableModel } from "@/lib/types";

interface TableNodeData {
  table: TableModel;
  selected: boolean;
}

function TableNode({ data, selected }: NodeProps<TableNodeData>): React.ReactElement {
  const { table } = data;
  const select = useSchemaStore((s) => s.selectTable);
  const openColumnEditor = useSchemaStore((s) => s.openColumnEditor);

  return (
    <div
      onClick={() => select(table.id)}
      className={clsx(
        "min-w-[220px] overflow-hidden rounded-lg border bg-panel shadow-xl",
        selected || data.selected
          ? "border-accent shadow-accent/20"
          : "border-border",
      )}
    >
      <div className="flex items-center justify-between border-b border-border bg-gradient-to-r from-panel-2 to-panel px-3 py-2">
        <span className="font-mono text-xs font-semibold text-foreground">
          {table.name}
        </span>
        <span className="text-[10px] text-muted">{table.columns.length} cols</span>
      </div>
      <div className="divide-y divide-border/60">
        {table.columns.map((c: Column) => (
          <div
            key={c.id}
            onDoubleClick={(e) => {
              e.stopPropagation();
              openColumnEditor(table.id, c.id);
            }}
            className="relative flex items-center gap-2 px-3 py-1.5 hover:bg-panel-2"
          >
            <Handle
              type="target"
              position={Position.Left}
              id={`${c.id}-t`}
              className="!h-2 !w-2"
            />
            {c.primaryKey ? (
              <KeyRound className="h-3 w-3 shrink-0 text-warn" />
            ) : (
              <Link2 className="h-3 w-3 shrink-0 text-muted/40" />
            )}
            <span className="flex-1 truncate font-mono text-[11px]">{c.name}</span>
            <span className="text-[10px] uppercase text-muted">{c.type}</span>
            <Handle
              type="source"
              position={Position.Right}
              id={`${c.id}-s`}
              className="!h-2 !w-2"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function RelationshipEdge(props: EdgeProps<{ relationship: Relationship }>): React.ReactElement {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, id } = props;
  const updateRelationship = useSchemaStore((s) => s.updateRelationship);
  const removeRelationship = useSchemaStore((s) => s.removeRelationship);
  const [path, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition,
  });
  const rel = data?.relationship;

  return (
    <>
      <path id={id} d={path} className="react-flow__edge-path" fill="none" />
      <EdgeLabelRenderer>
        <div
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          className="pointer-events-auto absolute flex items-center gap-1 rounded-md border border-border bg-panel px-1.5 py-0.5 text-[10px] shadow-md"
        >
          {rel && (
            <>
              <select
                value={rel.type}
                onChange={(e) =>
                  updateRelationship(rel.id, {
                    type: e.target.value as RelationshipType,
                  })
                }
                className="bg-transparent text-[10px] outline-none"
              >
                <option value="1:1">1:1</option>
                <option value="1:N">1:N</option>
                <option value="M:N">M:N</option>
              </select>
              {rel.type !== "1:1" && (
                <span className="text-muted">
                  {rel.minChildren}–{rel.maxChildren}
                </span>
              )}
              <button
                type="button"
                onClick={() => removeRelationship(rel.id)}
                className="text-muted hover:text-danger"
              >
                ×
              </button>
            </>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { table: TableNode };
const edgeTypes = { relationship: RelationshipEdge };

export function ErCanvas(): React.ReactElement {
  const tables = useSchemaStore((s) => s.tables);
  const relationships = useSchemaStore((s) => s.relationships);
  const selectedId = useSchemaStore((s) => s.selectedTableId);
  const updatePosition = useSchemaStore((s) => s.updateTablePosition);
  const addRelationship = useSchemaStore((s) => s.addRelationship);

  const nodes: Node<TableNodeData>[] = useMemo(
    () =>
      tables.map((t) => ({
        id: t.id,
        type: "table",
        position: t.position,
        data: { table: t, selected: t.id === selectedId },
      })),
    [tables, selectedId],
  );

  const edges: Edge[] = useMemo(
    () =>
      relationships.map((r) => ({
        id: r.id,
        source: r.sourceTableId,
        target: r.targetTableId,
        sourceHandle: `${r.sourceColumnId}-s`,
        targetHandle: `${r.targetColumnId}-t`,
        type: "relationship",
        data: { relationship: r },
      })),
    [relationships],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const updated = applyNodeChanges(changes, nodes);
      changes.forEach((ch) => {
        if (ch.type === "position" && ch.position) {
          updatePosition(ch.id, ch.position.x, ch.position.y);
        }
      });
      void updated;
    },
    [nodes, updatePosition],
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target || !conn.sourceHandle || !conn.targetHandle) return;
      const sourceColumnId = conn.sourceHandle.replace(/-s$/, "");
      const targetColumnId = conn.targetHandle.replace(/-t$/, "");
      addRelationship({
        sourceTableId: conn.source,
        targetTableId: conn.target,
        sourceColumnId,
        targetColumnId,
        type: "1:N",
        minChildren: 1,
        maxChildren: 5,
      });
    },
    [addRelationship],
  );

  return (
    <div className="relative flex-1 bg-background">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onConnect={onConnect}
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
      <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-border bg-panel/80 px-3 py-1.5 text-[10px] text-muted backdrop-blur">
        Drag column edges to create foreign keys · Double-click a column to edit
      </div>
    </div>
  );
}
