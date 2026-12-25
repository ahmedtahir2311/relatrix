"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api-client";
import { useHistoryStore } from "../stores/history.store";
import { useReplaceSchema } from "./use-schemas";
import type { Schema } from "@relatrix/contracts";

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

  const qc = useQueryClient();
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

  // An "Undo" button in a toast outlives the render that made it, so `schema`
  // may be out of date by the time it runs
  const live = (): Schema | undefined =>
    schema ? (qc.getQueryData<Schema>(queryKeys.schema(schema.id)) ?? schema) : undefined;

  const apply = async (target: Schema | null): Promise<void> => {
    if (!target || !schema) return;
    setApplying(true);
    try {
      await replace.mutateAsync(target);
    } catch {
      // Already reported: useReplaceSchema has meta.errorTitle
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
      const current = live();
      if (!current) return;
      const prev = undoStore(current);
      void apply(prev);
    },
    redo: () => {
      const current = live();
      if (!current) return;
      const next = redoStore(current);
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
