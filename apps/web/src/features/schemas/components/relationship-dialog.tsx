"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateRelationship } from "../hooks/use-schemas";
import { MAX_CHILDREN } from "../lib/constants";
import { OnDeleteOptions, RelationshipTypeOptions } from "./relationship-options";
import { toast } from "sonner";
import { canReference } from "@relatrix/contracts";
import type {
  OnDeleteAction,
  RelationshipType,
  Schema,
} from "@relatrix/contracts";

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
  }

  if (!draft) return null;

  const sourceTable = schema.tables.find((t) => t.id === draft.sourceTableId);
  const targetTable = schema.tables.find((t) => t.id === draft.targetTableId);
  const sourceColumn = sourceTable?.columns.find((c) => c.id === draft.sourceColumnId);
  const targetColumn = targetTable?.columns.find((c) => c.id === draft.targetColumnId);
  const typeMismatch = Boolean(
    sourceColumn && targetColumn && !canReference(sourceColumn.dataType, targetColumn.dataType),
  );

  const onTypeChange = (v: RelationshipType): void => {
    setType(v);
    if (v === "ONE_TO_ONE") {
      setMin(1);
      setMax(1);
    } else if (max < 2) {
      setMax(5);
    }
  };

  const submit = async (): Promise<void> => {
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
          ? "Relationship and join table created"
          : "Relationship created",
      );
      onClose();
    } catch (err) {
      toast.error("Couldn’t create the relationship", {
        description: (err as Error).message,
      });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>New relationship</DialogTitle>
          <DialogDescription className="leading-6 break-words">
            <span translate="no" className="font-mono text-xs text-foreground">{sourceTable?.name}.{sourceColumn?.name}</span>
            {" references "}
            <span translate="no" className="font-mono text-xs text-foreground">{targetTable?.name}.{targetColumn?.name}</span>
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          onSubmit={(e) => { e.preventDefault(); void submit(); }}
          className="grid gap-4"
        >
          {typeMismatch && (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs text-pretty text-danger-soft">
              A foreign key needs matching types, but {sourceColumn?.name} is {sourceColumn?.dataType} and{" "}
              {targetColumn?.name} is {targetColumn?.dataType}. Change one of the columns first.
            </p>
          )}

          <Field
            label="Type"
            info="relationshipType"
            hint={type === "MANY_TO_MANY" ? "Relatrix adds a join table for this." : undefined}
          >
            <Select value={type} onValueChange={(v) => onTypeChange(v as RelationshipType)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><RelationshipTypeOptions /></SelectContent>
            </Select>
          </Field>

          {type !== "ONE_TO_ONE" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Min children">
                <NumberInput value={min} min={0} max={max} onCommit={setMin} />
              </Field>
              <Field label="Max children" info="children">
                <NumberInput value={max} min={Math.max(1, min)} max={MAX_CHILDREN} onCommit={setMax} />
              </Field>
            </div>
          )}

          <Field label="On delete" info="onDelete">
            <Select value={onDelete} onValueChange={(v) => setOnDelete(v as OnDeleteAction)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><OnDeleteOptions /></SelectContent>
            </Select>
          </Field>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={typeMismatch || create.isPending}>
              {create.isPending ? "Creating…" : "Create relationship"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
