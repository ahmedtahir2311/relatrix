"use client";

import { create } from "zustand";

interface SchemaEditorState {
  selectedTableId: string | null;
  selectedColumnId: string | null;
  selectedRelationshipId: string | null;
  viewport: { x: number; y: number; zoom: number };
  pendingTablePositions: Record<string, { x: number; y: number }>;

  selectTable: (id: string | null) => void;
  selectColumn: (tableId: string | null, columnId: string | null) => void;
  selectRelationship: (id: string | null) => void;
  clearSelection: () => void;
  setViewport: (viewport: { x: number; y: number; zoom: number }) => void;
  stagePosition: (tableId: string, x: number, y: number) => void;
  clearPendingPositions: () => void;
}

export const useSchemaEditorStore = create<SchemaEditorState>((set) => ({
  selectedTableId: null,
  selectedColumnId: null,
  selectedRelationshipId: null,
  viewport: { x: 0, y: 0, zoom: 1 },
  pendingTablePositions: {},

  selectTable: (id) =>
    set({ selectedTableId: id, selectedColumnId: null, selectedRelationshipId: null }),
  selectColumn: (tableId, columnId) =>
    set({ selectedTableId: tableId, selectedColumnId: columnId, selectedRelationshipId: null }),
  selectRelationship: (id) =>
    set({ selectedRelationshipId: id, selectedTableId: null, selectedColumnId: null }),
  clearSelection: () =>
    set({ selectedTableId: null, selectedColumnId: null, selectedRelationshipId: null }),
  setViewport: (viewport) => set({ viewport }),
  stagePosition: (tableId, x, y) =>
    set((s) => ({
      pendingTablePositions: { ...s.pendingTablePositions, [tableId]: { x, y } },
    })),
  clearPendingPositions: () => set({ pendingTablePositions: {} }),
}));
