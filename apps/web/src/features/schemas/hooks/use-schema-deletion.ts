"use client";

import { toast } from "sonner";
import { useDeleteColumn, useDeleteRelationship, useDeleteTable } from "./use-schemas";
import type { Schema } from "@relatrix/contracts";

interface Api {
  deleteTable: (id: string) => void;
  deleteColumn: (id: string) => void;
  deleteRelationship: (id: string) => void;
}

/** Deletes in the editor don't ask first: each one confirms with a toast that can undo it. */
export function useSchemaDeletion(schema: Schema | undefined, onUndo: () => void): Api {
  const table = useDeleteTable(schema?.id ?? "");
  const column = useDeleteColumn(schema?.id ?? "");
  const relationship = useDeleteRelationship(schema?.id ?? "");

  const announce = (what: string): void => {
    toast.success(`Deleted ${what}`, { action: { label: "Undo", onClick: onUndo } });
  };

  return {
    deleteTable: (id) => {
      const name = schema?.tables.find((t) => t.id === id)?.name ?? "the table";
      table.mutate(id, { onSuccess: () => announce(name) });
    },
    deleteColumn: (id) => {
      const name = schema?.tables.flatMap((t) => t.columns).find((c) => c.id === id)?.name ?? "the column";
      column.mutate(id, { onSuccess: () => announce(name) });
    },
    deleteRelationship: (id) => relationship.mutate(id, { onSuccess: () => announce("the relationship") }),
  };
}
