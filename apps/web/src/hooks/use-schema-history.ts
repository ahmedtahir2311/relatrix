"use client";

import { useEffect, useRef } from "react";
import { useHistoryStore } from "@/stores/history.store";
import { useReplaceSchema } from "@/hooks/queries/use-schemas";
import type { Schema } from "@/types/schema.types";

interface Api {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  pending: boolean;
}

/**
 * Records every schema change as a snapshot. On undo/redo, calls PUT /schemas/:id
 * to replace the entire schema, then suppresses the resulting query update so it
 * doesn't loop back into the history stack.
 */
export function useSchemaHistory(schema: Schema | null | undefined): Api {
  const recordChange = useHistoryStore((s) => s.recordChange);
  const undoStore = useHistoryStore((s) => s.undo);
  const redoStore = useHistoryStore((s) => s.redo);
  const setApplying = useHistoryStore((s) => s.setApplyingFromHistory);
  const canUndo = useHistoryStore((s) =>
    schema ? s.canUndo(schema.id) : false,
  );
  const canRedo = useHistoryStore((s) =>
    schema ? s.canRedo(schema.id) : false,
  );

  const replace = useReplaceSchema(schema?.id ?? "");
  const lastSnapshot = useRef<Schema | null>(null);

  useEffect(() => {
    if (!schema) return;
    if (useHistoryStore.getState().applyingFromHistory) {
      lastSnapshot.current = schema;
      return;
    }
    if (lastSnapshot.current && lastSnapshot.current.id === schema.id) {
      // Skip recording if nothing of substance changed (avoid noise from
      // updatedAt / version bumps).
      const a = stripVolatile(lastSnapshot.current);
      const b = stripVolatile(schema);
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        recordChange(lastSnapshot.current);
      }
    }
    lastSnapshot.current = schema;
  }, [schema, recordChange]);

  const apply = async (target: Schema | null): Promise<void> => {
    if (!target || !schema) return;
    setApplying(true);
    try {
      await replace.mutateAsync(target);
    } finally {
      // Allow the resulting query update to settle before re-enabling capture.
      setTimeout(() => setApplying(false), 0);
    }
  };

  return {
    canUndo,
    canRedo,
    pending: replace.isPending,
    undo: () => {
      if (!schema) return;
      const prev = undoStore(schema);
      void apply(prev);
    },
    redo: () => {
      if (!schema) return;
      const next = redoStore(schema);
      void apply(next);
    },
  };
}

function stripVolatile(s: Schema): Omit<Schema, "updatedAt" | "version"> {
  const { updatedAt: _u, version: _v, ...rest } = s;
  void _u;
  void _v;
  return rest;
}
