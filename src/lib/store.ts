"use client";

import { create } from "zustand";
import type {
  Column,
  GenerationConfig,
  GenerationProgress,
  Relationship,
  TableModel,
} from "./types";
import {
  MOCK_GENERATION_CONFIG,
  MOCK_RELATIONSHIPS,
  MOCK_TABLES,
} from "./mock-data";

interface StoreState {
  tables: TableModel[];
  relationships: Relationship[];
  config: GenerationConfig;
  progress: GenerationProgress;
  selectedTableId: string | null;
  editingColumn: { tableId: string; columnId: string | null } | null;

  selectTable: (id: string | null) => void;
  openColumnEditor: (tableId: string, columnId: string | null) => void;
  closeColumnEditor: () => void;

  addTable: () => void;
  removeTable: (id: string) => void;
  renameTable: (id: string, name: string) => void;
  updateTablePosition: (id: string, x: number, y: number) => void;

  addColumn: (tableId: string) => void;
  updateColumn: (tableId: string, column: Column) => void;
  removeColumn: (tableId: string, columnId: string) => void;

  addRelationship: (rel: Omit<Relationship, "id">) => void;
  updateRelationship: (id: string, patch: Partial<Relationship>) => void;
  removeRelationship: (id: string) => void;

  updateConfig: (patch: Partial<GenerationConfig>) => void;
  startMockGeneration: () => void;
  resetProgress: () => void;
}

const initialProgress: GenerationProgress = {
  status: "idle",
  totalRows: 0,
  completedRows: 0,
  log: [],
  perTable: {},
};

let mockTimer: ReturnType<typeof setInterval> | null = null;

const uid = (prefix: string): string =>
  `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

export const useSchemaStore = create<StoreState>((set, get) => ({
  tables: MOCK_TABLES,
  relationships: MOCK_RELATIONSHIPS,
  config: MOCK_GENERATION_CONFIG,
  progress: initialProgress,
  selectedTableId: MOCK_TABLES[0]?.id ?? null,
  editingColumn: null,

  selectTable: (id) => set({ selectedTableId: id }),
  openColumnEditor: (tableId, columnId) =>
    set({ editingColumn: { tableId, columnId } }),
  closeColumnEditor: () => set({ editingColumn: null }),

  addTable: () => {
    const id = uid("t");
    const pkId = uid("c");
    const newTable: TableModel = {
      id,
      name: `new_table_${get().tables.length + 1}`,
      position: { x: 200 + Math.random() * 200, y: 200 + Math.random() * 200 },
      columns: [
        {
          id: pkId,
          name: "id",
          type: "UUID",
          primaryKey: true,
          nullable: false,
          unique: true,
        },
      ],
    };
    set({ tables: [...get().tables, newTable], selectedTableId: id });
  },
  removeTable: (id) =>
    set({
      tables: get().tables.filter((t) => t.id !== id),
      relationships: get().relationships.filter(
        (r) => r.sourceTableId !== id && r.targetTableId !== id,
      ),
      selectedTableId:
        get().selectedTableId === id ? null : get().selectedTableId,
    }),
  renameTable: (id, name) =>
    set({
      tables: get().tables.map((t) => (t.id === id ? { ...t, name } : t)),
    }),
  updateTablePosition: (id, x, y) =>
    set({
      tables: get().tables.map((t) =>
        t.id === id ? { ...t, position: { x, y } } : t,
      ),
    }),

  addColumn: (tableId) =>
    set({
      tables: get().tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              columns: [
                ...t.columns,
                {
                  id: uid("c"),
                  name: `column_${t.columns.length + 1}`,
                  type: "VARCHAR",
                  primaryKey: false,
                  nullable: true,
                  unique: false,
                },
              ],
            }
          : t,
      ),
    }),
  updateColumn: (tableId, column) =>
    set({
      tables: get().tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              columns: t.columns.map((c) => (c.id === column.id ? column : c)),
            }
          : t,
      ),
    }),
  removeColumn: (tableId, columnId) =>
    set({
      tables: get().tables.map((t) =>
        t.id === tableId
          ? { ...t, columns: t.columns.filter((c) => c.id !== columnId) }
          : t,
      ),
    }),

  addRelationship: (rel) =>
    set({
      relationships: [...get().relationships, { ...rel, id: uid("r") }],
    }),
  updateRelationship: (id, patch) =>
    set({
      relationships: get().relationships.map((r) =>
        r.id === id ? { ...r, ...patch } : r,
      ),
    }),
  removeRelationship: (id) =>
    set({
      relationships: get().relationships.filter((r) => r.id !== id),
    }),

  updateConfig: (patch) => set({ config: { ...get().config, ...patch } }),

  resetProgress: () => {
    if (mockTimer) {
      clearInterval(mockTimer);
      mockTimer = null;
    }
    set({ progress: initialProgress });
  },

  startMockGeneration: () => {
    if (mockTimer) clearInterval(mockTimer);
    const { tables, relationships, config } = get();

    const perTable: Record<string, { completed: number; total: number }> = {};
    const parentIds = new Set(tables.map((t) => t.id));
    relationships.forEach((r) => parentIds.delete(r.targetTableId));

    let total = 0;
    tables.forEach((t) => {
      const isParent = parentIds.has(t.id);
      const incoming = relationships.find((r) => r.targetTableId === t.id);
      const target = isParent
        ? config.primaryRowCount
        : incoming
          ? Math.round(
              ((incoming.minChildren + incoming.maxChildren) / 2) *
                config.primaryRowCount,
            )
          : config.primaryRowCount;
      perTable[t.id] = { completed: 0, total: target };
      total += target;
    });

    const startTime = Date.now();
    set({
      progress: {
        status: "running",
        totalRows: total,
        completedRows: 0,
        currentTable: tables[0]?.name,
        startTime,
        log: [
          {
            timestamp: startTime,
            level: "info",
            message: `Generation started · seed=${config.seed} · batch=${config.batchSize}`,
          },
          {
            timestamp: startTime,
            level: "info",
            message: `Topological sort complete · ${tables.length} tables · ${relationships.length} relationships`,
          },
        ],
        perTable,
      },
    });

    const tableOrder = tables.map((t) => t.id);
    let cursor = 0;

    mockTimer = setInterval(() => {
      const state = get();
      if (state.progress.status !== "running") {
        if (mockTimer) clearInterval(mockTimer);
        return;
      }

      const tableId = tableOrder[cursor];
      if (!tableId) {
        if (mockTimer) clearInterval(mockTimer);
        const finishTs = Date.now();
        set({
          progress: {
            ...state.progress,
            status: "complete",
            completedRows: state.progress.totalRows,
            currentTable: undefined,
            log: [
              ...state.progress.log,
              {
                timestamp: finishTs,
                level: "info",
                message: `Generation complete · ${state.progress.totalRows.toLocaleString()} rows in ${(
                  (finishTs - (state.progress.startTime ?? finishTs)) /
                  1000
                ).toFixed(1)}s`,
              },
            ],
          },
        });
        return;
      }

      const tProg = state.progress.perTable[tableId];
      const tableMeta = tables.find((t) => t.id === tableId);
      const step = Math.max(1, Math.round(tProg.total * 0.18));
      const next = Math.min(tProg.total, tProg.completed + step);

      const newPerTable = {
        ...state.progress.perTable,
        [tableId]: { ...tProg, completed: next },
      };
      const newCompleted = Object.values(newPerTable).reduce(
        (s, x) => s + x.completed,
        0,
      );
      const elapsed = (Date.now() - (state.progress.startTime ?? Date.now())) / 1000;
      const rate = newCompleted / Math.max(elapsed, 0.1);
      const eta = (state.progress.totalRows - newCompleted) / Math.max(rate, 1);

      const log = [...state.progress.log];
      if (next === tProg.total) {
        log.push({
          timestamp: Date.now(),
          level: "info",
          message: `✓ ${tableMeta?.name} · ${next.toLocaleString()} rows inserted`,
        });
        cursor += 1;
      }

      set({
        progress: {
          ...state.progress,
          currentTable: tableMeta?.name,
          completedRows: newCompleted,
          perTable: newPerTable,
          etaSeconds: Math.round(eta),
          log,
        },
      });
    }, 600);
  },
}));
