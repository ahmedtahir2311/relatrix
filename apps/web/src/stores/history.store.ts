"use client";

import { create } from "zustand";
import type { Schema } from "@/types/schema.types";

const MAX_HISTORY = 50;

interface SchemaHistory {
  past: Schema[];
  future: Schema[];
}

interface HistoryState {
  bySchemaId: Record<string, SchemaHistory>;
  /** True while applying an undo/redo so the change-watcher can ignore it. */
  applyingFromHistory: boolean;

  recordChange: (prev: Schema) => void;
  undo: (current: Schema) => Schema | null;
  redo: (current: Schema) => Schema | null;
  clear: (schemaId: string) => void;
  setApplyingFromHistory: (v: boolean) => void;

  canUndo: (schemaId: string) => boolean;
  canRedo: (schemaId: string) => boolean;
}

const empty = (): SchemaHistory => ({ past: [], future: [] });

export const useHistoryStore = create<HistoryState>((set, get) => ({
  bySchemaId: {},
  applyingFromHistory: false,

  recordChange: (prev) =>
    set((s) => {
      if (s.applyingFromHistory) return s;
      const h = s.bySchemaId[prev.id] ?? empty();
      const past = [...h.past, prev].slice(-MAX_HISTORY);
      return {
        bySchemaId: { ...s.bySchemaId, [prev.id]: { past, future: [] } },
      };
    }),

  undo: (current) => {
    const state = get();
    const h = state.bySchemaId[current.id];
    if (!h || h.past.length === 0) return null;
    const previous = h.past[h.past.length - 1];
    set({
      bySchemaId: {
        ...state.bySchemaId,
        [current.id]: {
          past: h.past.slice(0, -1),
          future: [...h.future, current].slice(-MAX_HISTORY),
        },
      },
    });
    return previous;
  },

  redo: (current) => {
    const state = get();
    const h = state.bySchemaId[current.id];
    if (!h || h.future.length === 0) return null;
    const next = h.future[h.future.length - 1];
    set({
      bySchemaId: {
        ...state.bySchemaId,
        [current.id]: {
          past: [...h.past, current].slice(-MAX_HISTORY),
          future: h.future.slice(0, -1),
        },
      },
    });
    return next;
  },

  clear: (schemaId) =>
    set((s) => ({
      bySchemaId: { ...s.bySchemaId, [schemaId]: empty() },
    })),

  setApplyingFromHistory: (v) => set({ applyingFromHistory: v }),

  canUndo: (schemaId) => (get().bySchemaId[schemaId]?.past.length ?? 0) > 0,
  canRedo: (schemaId) => (get().bySchemaId[schemaId]?.future.length ?? 0) > 0,
}));

export type SchemaHistorySnapshot = SchemaHistory;
