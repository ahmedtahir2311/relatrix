"use client";

import { useCallback, useMemo } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  applyNodeChanges,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
} from "reactflow";
import { useCreateRelationship, useUpdateTable } from "@/hooks/queries/use-schemas";
import { useSchemaEditorStore } from "@/stores/schema.store";
import type { Schema } from "@/types/schema.types";
import { TableNode, type TableNodeData } from "./table-node";
import { RelationshipEdge, type RelationshipEdgeData } from "./relationship-edge";

const nodeTypes = { table: TableNode };
const edgeTypes = { relationship: RelationshipEdge };

interface Props {
  schema: Schema;
}

export function SchemaCanvas({ schema }: Props): React.ReactElement {
  const selectedTableId = useSchemaEditorStore((s) => s.selectedTableId);
  const stagePosition = useSchemaEditorStore((s) => s.stagePosition);
  const updateTable = useUpdateTable(schema.id);
  const createRel = useCreateRelationship(schema.id);

  const nodes: Node<TableNodeData>[] = useMemo(
    () =>
      schema.tables.map((t) => ({
        id: t.id,
        type: "table",
        position: { x: t.positionX, y: t.positionY },
        data: { table: t, selected: t.id === selectedTableId },
      })),
    [schema.tables, selectedTableId],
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

  const selectRelationship = useSchemaEditorStore((s) => s.selectRelationship);
  const clearSelection = useSchemaEditorStore((s) => s.clearSelection);

  const onEdgeClick = useCallback(
    (_e: React.MouseEvent, edge: Edge) => {
      selectRelationship(edge.id);
    },
    [selectRelationship],
  );

  const onPaneClick = useCallback(() => {
    clearSelection();
  }, [clearSelection]);

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target || !conn.sourceHandle || !conn.targetHandle) return;
      const sourceColumnId = conn.sourceHandle.replace(/-s$/, "");
      const targetColumnId = conn.targetHandle.replace(/-t$/, "");
      createRel.mutate({
        sourceTableId: conn.source,
        targetTableId: conn.target,
        sourceColumnId,
        targetColumnId,
        relationshipType: "ONE_TO_MANY",
        minCardinality: 1,
        maxCardinality: 5,
        onDelete: "CASCADE",
      });
    },
    [createRel],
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
      <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-border bg-panel/80 px-3 py-1.5 text-[10px] text-muted-foreground backdrop-blur">
        Drag column edges to create foreign keys · Double-click a column to edit
      </div>
    </div>
  );
}
