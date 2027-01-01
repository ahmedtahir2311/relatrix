"use client";

import { memo } from "react";
import { EdgeLabelRenderer, getBezierPath, type EdgeProps } from "reactflow";
import { X } from "lucide-react";
import { useUpdateRelationship } from "../hooks/use-schemas";
import { MAX_CHILDREN, RELATIONSHIP_LABELS } from "../lib/constants";
import type {
  Relationship,
  RelationshipType,
} from "@relatrix/contracts";

export interface RelationshipEdgeData {
  relationship: Relationship;
  schemaId: string;
  onDelete: (id: string) => void;
}

function RelationshipEdgeImpl(props: EdgeProps<RelationshipEdgeData>): React.ReactElement {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data } = props;
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });
  const update = useUpdateRelationship(data?.schemaId ?? "");
  const rel = data?.relationship;

  return (
    <>
      <path id={id} d={path} className="react-flow__edge-path" fill="none" />
      <EdgeLabelRenderer>
        <div
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
          className="pointer-events-auto absolute flex items-center gap-1 rounded-md border border-border bg-panel px-1.5 py-0.5 text-[11px] shadow-md"
        >
          {rel && (
            <>
              <select
                aria-label="Relationship type"
                value={rel.relationshipType}
                onChange={(e) => update.mutate({ id: rel.id, relationshipType: e.target.value as RelationshipType })}
                className="rounded-sm bg-panel text-[11px]"
              >
                <option value="ONE_TO_ONE">{RELATIONSHIP_LABELS.ONE_TO_ONE}</option>
                <option value="ONE_TO_MANY">{RELATIONSHIP_LABELS.ONE_TO_MANY}</option>
                <option value="MANY_TO_MANY">{RELATIONSHIP_LABELS.MANY_TO_MANY}</option>
              </select>
              {rel.relationshipType !== "ONE_TO_ONE" && (
                <span className="text-muted-foreground tabular-nums" title="Children per parent">
                  {rel.minCardinality}–{rel.maxCardinality >= MAX_CHILDREN ? "any" : rel.maxCardinality}
                </span>
              )}
              <button
                type="button"
                onClick={() => data?.onDelete(rel.id)}
                className="-mr-1 rounded-sm p-1 text-muted-foreground transition-colors hover:text-danger"
                aria-label="Delete relationship"
                title="Delete relationship"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export const RelationshipEdge = memo(RelationshipEdgeImpl);
