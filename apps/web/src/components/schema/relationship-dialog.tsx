"use client";

import { useState } from "react";
import { XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateRelationship } from "@/hooks/queries/use-schemas";
import type {
  OnDeleteAction,
  RelationshipType,
  Schema,
} from "@/types/schema.types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface RelationshipDraft {
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
}

interface Props {
  schema: Schema;
  draft: RelationshipDraft | null;
  onClose: () => void;
}

export function RelationshipDialog({ schema, draft, onClose }: Props): React.ReactElement | null {
  const create = useCreateRelationship(schema.id);
  const [type, setType] = useState<RelationshipType>("ONE_TO_MANY");
  const [min, setMin] = useState(1);
  const [max, setMax] = useState(5);
  const [onDelete, setOnDelete] = useState<OnDeleteAction>("CASCADE");
  const [cardinalityError, setCardinalityError] = useState<string | null>(null);

  // Reset the form whenever a new draft edge is being created, adjusted
  // directly during render rather than in an effect (see connection-form.tsx
  // for why).
  const draftKey = draft ? `${draft.sourceColumnId}:${draft.targetColumnId}` : null;
  const [prevDraftKey, setPrevDraftKey] = useState(draftKey);
  if (draftKey !== prevDraftKey) {
    setPrevDraftKey(draftKey);
    setType("ONE_TO_MANY");
    setMin(1);
    setMax(5);
    setOnDelete("CASCADE");
    setCardinalityError(null);
  }

  if (!draft) return null;

  const sourceTable = schema.tables.find((t) => t.id === draft.sourceTableId);
  const targetTable = schema.tables.find((t) => t.id === draft.targetTableId);
  const sourceColumn = sourceTable?.columns.find((c) => c.id === draft.sourceColumnId);
  const targetColumn = targetTable?.columns.find((c) => c.id === draft.targetColumnId);
  const typeMismatch =
    sourceColumn && targetColumn && sourceColumn.dataType !== targetColumn.dataType;

  const onTypeChange = (v: RelationshipType): void => {
    setType(v);
    setCardinalityError(null);
    if (v === "ONE_TO_ONE") {
      setMin(1);
      setMax(1);
    } else if (max < 2) {
      setMax(5);
    }
  };

  const submit = async (): Promise<void> => {
    if (typeMismatch) {
      toast.error("Type mismatch", {
        description: `Cannot relate ${sourceColumn?.dataType} to ${targetColumn?.dataType}`,
      });
      return;
    }
    if (min < 0 || max < 1) {
      setCardinalityError("Min must be ≥ 0 and max must be ≥ 1");
      return;
    }
    if (min > max) {
      setCardinalityError("Min must be ≤ max");
      return;
    }
    setCardinalityError(null);
    try {
      await create.mutateAsync({
        ...draft,
        relationshipType: type,
        minCardinality: min,
        maxCardinality: max,
        onDelete,
      });
      toast.success(
        type === "MANY_TO_MANY"
          ? "Relationship + join table created"
          : "Relationship created",
      );
      onClose();
    } catch (err) {
      toast.error("Could not create relationship", {
        description: String((err as Error).message ?? err),
      });
    }
  };

  return (
    <Dialog open={Boolean(draft)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>New Relationship</DialogTitle>
          <DialogDescription className="sr-only">
            Configure relationship type, cardinality, and on-delete action.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="rounded-md border border-border bg-panel-2 p-3 font-mono text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Parent</span>
              <span>
                {sourceTable?.name}.{sourceColumn?.name}{" "}
                <span className="text-muted-foreground">({sourceColumn?.dataType})</span>
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Child</span>
              <span>
                {targetTable?.name}.{targetColumn?.name}{" "}
                <span className="text-muted-foreground">({targetColumn?.dataType})</span>
              </span>
            </div>
            {typeMismatch && (
              <div className="mt-2 rounded bg-danger/15 px-2 py-1 text-[10px] text-danger">
                Type mismatch — column types must match for a valid foreign key.
              </div>
            )}
          </div>

          <div>
            <Label className="mb-1 block text-[10px] uppercase tracking-wider text-muted-foreground">
              Type
            </Label>
            <Select value={type} onValueChange={(v) => onTypeChange(v as RelationshipType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ONE_TO_ONE">One-to-One (1:1)</SelectItem>
                <SelectItem value="ONE_TO_MANY">One-to-Many (1:N)</SelectItem>
                <SelectItem value="MANY_TO_MANY">
                  Many-to-Many (M:N) · auto-creates join table
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {type !== "ONE_TO_ONE" && (
            <div className="space-y-1">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="mb-1 block text-[10px] uppercase tracking-wider text-muted-foreground">
                    Min children
                  </Label>
                  <Input
                    type="number"
                    value={min}
                    onChange={(e) => { setMin(Math.max(0, Number(e.target.value) || 0)); setCardinalityError(null); }}
                    className={cn("font-mono", cardinalityError && "border-danger/60 focus-visible:ring-danger/40")}
                  />
                </div>
                <div>
                  <Label className="mb-1 block text-[10px] uppercase tracking-wider text-muted-foreground">
                    Max children
                  </Label>
                  <Input
                    type="number"
                    value={max}
                    onChange={(e) => { setMax(Math.max(0, Number(e.target.value) || 0)); setCardinalityError(null); }}
                    className={cn("font-mono", cardinalityError && "border-danger/60 focus-visible:ring-danger/40")}
                  />
                </div>
              </div>
              {cardinalityError && (
                <p className="flex items-center gap-1 text-[11px] text-danger">
                  <XCircle className="h-3 w-3 shrink-0" />
                  {cardinalityError}
                </p>
              )}
            </div>
          )}

          <div>
            <Label className="mb-1 block text-[10px] uppercase tracking-wider text-muted-foreground">
              On delete
            </Label>
            <Select value={onDelete} onValueChange={(v) => setOnDelete(v as OnDeleteAction)}>
              <SelectTrigger>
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

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={typeMismatch || create.isPending}>
            {create.isPending ? "Creating…" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
