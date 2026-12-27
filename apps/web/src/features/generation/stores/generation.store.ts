"use client";

import { create } from "zustand";
import type {
  CompletedEvent,
  FailedEvent,
  GenerationEvent,
  ProgressEvent,
  TableCompleteEvent,
  TableStat,
} from "../types";
import type {
  Recipe,
  GenerationErrorInfo,
  GenerationExportInfo,
} from "@relatrix/contracts";

export type GenerationStatus =
  | "idle"
  | "connecting"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

interface GenerationState {
  jobId: string | null;
  status: GenerationStatus;
  connectionMode: "websocket" | "polling";

  tableRowCounts: Record<string, number>;
  setTableRowCount: (tableId: string, count: number) => void;
  getTableRowCount: (tableId: string) => number;

  /** Settings from a recipe, for the panel of one schema to start with. */
  preset: { schemaId: string; recipe: Recipe } | null;
  applyPreset: (schemaId: string, recipe: Recipe) => void;

  currentTable: string | null;
  tableProgress: { rows: number; total: number; percent: number } | null;
  overall: {
    rowsGenerated: number;
    rowsEstimated: number;
    percent: number;
    elapsedMs: number;
    estimatedRemainingMs: number | null;
    rowsPerSecond: number;
  };
  tableStats: Record<string, TableStat>;
  insertOrder: string[];
  exportInfo: GenerationExportInfo | null;
  errorInfo: GenerationErrorInfo | null;
  log: Array<{ ts: number; level: "info" | "warn" | "error"; message: string }>;

  setMode: (mode: "websocket" | "polling") => void;
  startJob: (jobId: string) => void;
  applyEvent: (event: GenerationEvent) => void;
  cancel: () => void;
  reset: () => void;
}

const initialOverall = {
  rowsGenerated: 0,
  rowsEstimated: 0,
  percent: 0,
  elapsedMs: 0,
  estimatedRemainingMs: null,
  rowsPerSecond: 0,
} as const;

export const useGenerationStore = create<GenerationState>((set, get) => ({
  jobId: null,
  status: "idle",
  connectionMode: "websocket",

  tableRowCounts: {},
  setTableRowCount: (tableId, count) =>
    set((s) => ({ tableRowCounts: { ...s.tableRowCounts, [tableId]: count } })),
  getTableRowCount: (tableId) => get().tableRowCounts[tableId] ?? 100,

  preset: null,
  applyPreset: (schemaId, recipe) =>
    set((s) => ({
      preset: { schemaId, recipe },
      tableRowCounts: { ...s.tableRowCounts, ...Object.fromEntries(recipe.design.tables.map((t) => [t.id, Math.max(1, recipe.rows[t.name] ?? 100)])) },
    })),

  currentTable: null,
  tableProgress: null,
  overall: { ...initialOverall },
  tableStats: {},
  insertOrder: [],
  exportInfo: null,
  errorInfo: null,
  log: [],

  setMode: (mode) => set({ connectionMode: mode }),
  startJob: (jobId) =>
    set({
      jobId,
      status: "connecting",
      currentTable: null,
      tableProgress: null,
      overall: { ...initialOverall },
      tableStats: {},
      insertOrder: [],
      exportInfo: null,
      errorInfo: null,
      log: [
        {
          ts: Date.now(),
          level: "info",
          message: `Job ${jobId} queued · awaiting events`,
        },
      ],
    }),

  applyEvent: (event) => {
    const s = get();
    switch (event.type) {
      case "job.started": {
        const tableStats: Record<string, TableStat> = {};
        Object.entries(event.perTable).forEach(([tid, info]) => {
          tableStats[tid] = {
            tableId: tid,
            tableName: info.tableName,
            status: "pending",
            rowsGenerated: 0,
            rowsEstimated: info.total,
          };
        });
        set({
          status: "running",
          insertOrder: event.insertOrder,
          tableStats,
          overall: { ...initialOverall, rowsEstimated: event.totalRows },
          log: [
            ...s.log,
            {
              ts: event.startedAt,
              level: "info",
              message: `Generation started · ${event.totalRows.toLocaleString()} rows planned across ${event.insertOrder.length} tables`,
            },
          ],
        });
        break;
      }
      case "table.started": {
        const ts = s.tableStats[event.tableId];
        set({
          currentTable: event.tableName,
          tableStats: {
            ...s.tableStats,
            [event.tableId]: {
              ...(ts ?? {
                tableId: event.tableId,
                tableName: event.tableName,
                rowsGenerated: 0,
                rowsEstimated: event.total,
              }),
              status: "running",
              startedAt: event.at,
            },
          },
          log: [...s.log, { ts: event.at, level: "info", message: `→ ${event.tableName}` }],
        });
        break;
      }
      case "progress": {
        const ev = event as ProgressEvent;
        const ts = s.tableStats[ev.tableId];
        const percentTable = ev.totalInTable > 0 ? (ev.rowsInTable / ev.totalInTable) * 100 : 0;
        const percentOverall = ev.totalOverall > 0 ? (ev.rowsOverall / ev.totalOverall) * 100 : 0;
        set({
          currentTable: ev.tableName,
          tableProgress: { rows: ev.rowsInTable, total: ev.totalInTable, percent: percentTable },
          tableStats: {
            ...s.tableStats,
            [ev.tableId]: {
              ...(ts ?? {
                tableId: ev.tableId,
                tableName: ev.tableName,
                status: "running",
                rowsEstimated: ev.totalInTable,
                rowsGenerated: 0,
              }),
              rowsGenerated: ev.rowsInTable,
            },
          },
          overall: {
            rowsGenerated: ev.rowsOverall,
            rowsEstimated: ev.totalOverall,
            percent: percentOverall,
            elapsedMs: ev.elapsedMs,
            estimatedRemainingMs: ev.estimatedRemainingMs,
            rowsPerSecond: ev.rowsPerSecond,
          },
        });
        break;
      }
      case "table.completed": {
        const ev = event as TableCompleteEvent;
        const ts = s.tableStats[ev.tableId];
        set({
          tableStats: {
            ...s.tableStats,
            [ev.tableId]: {
              ...(ts ?? {
                tableId: ev.tableId,
                tableName: ev.tableName,
                status: "running",
                rowsEstimated: ev.rows,
                rowsGenerated: ev.rows,
              }),
              status: "completed",
              rowsGenerated: ev.rows,
              completedAt: Date.now(),
            },
          },
          log: [
            ...s.log,
            {
              ts: Date.now(),
              level: "info",
              message: `✓ ${ev.tableName} · ${ev.rows.toLocaleString()} rows in ${(ev.durationMs / 1000).toFixed(1)}s`,
            },
          ],
        });
        break;
      }
      case "job.completed": {
        const ev = event as CompletedEvent;
        // Force every table (and the overall counter) to its fully-generated
        // state on completion, rather than trusting that progress/
        // table.completed events already got it there — a job that finishes
        // faster than the client can subscribe skips straight from
        // job.started to job.completed with no progress events in between.
        const tableStats = Object.fromEntries(
          Object.entries(s.tableStats).map(([tid, ts]) => [
            tid,
            { ...ts, status: "completed" as const, rowsGenerated: ts.rowsEstimated },
          ]),
        );
        set({
          status: "completed",
          currentTable: null,
          tableStats,
          overall: { ...s.overall, rowsGenerated: ev.totalRows, percent: 100 },
          exportInfo: ev.exportInfo ?? null,
          log: [
            ...s.log,
            {
              ts: ev.at,
              level: "info",
              message: `Generation complete · ${ev.totalRows.toLocaleString()} rows in ${(ev.durationMs / 1000).toFixed(1)}s`,
            },
          ],
        });
        break;
      }
      case "job.failed": {
        const ev = event as FailedEvent;
        set({
          status: "failed",
          errorInfo: ev.error,
          log: [...s.log, { ts: ev.at, level: "error", message: `${ev.error.code}: ${ev.error.message}` }],
        });
        break;
      }
      case "job.cancelled": {
        set({
          status: "cancelled",
          log: [...s.log, { ts: event.at, level: "warn", message: "Generation cancelled by user" }],
        });
        break;
      }
    }
  },

  cancel: () => set({ status: "cancelled" }),
  reset: () =>
    set({
      jobId: null,
      status: "idle",
      currentTable: null,
      tableProgress: null,
      overall: { ...initialOverall },
      tableStats: {},
      insertOrder: [],
      exportInfo: null,
      errorInfo: null,
      log: [],
    }),
}));
