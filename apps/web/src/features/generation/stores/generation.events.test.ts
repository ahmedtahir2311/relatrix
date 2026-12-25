import { beforeEach, describe, expect, it } from "vitest";
import type { GenerationEvent } from "../types";
import { useGenerationStore } from "./generation.store";

const store = () => useGenerationStore.getState();
const apply = (...events: Array<Record<string, unknown>>) =>
  events.forEach((e) => store().applyEvent({ jobId: "j", ...e } as unknown as GenerationEvent));

const started = {
  type: "job.started", totalRows: 30, insertOrder: ["u", "o"], startedAt: 1,
  perTable: { u: { tableName: "users", total: 10 }, o: { tableName: "orders", total: 20 } },
};
const progress = {
  type: "progress", tableId: "u", tableName: "users", rowsInTable: 5, totalInTable: 10, rowsOverall: 5, totalOverall: 30,
  rowsPerSecond: 50, elapsedMs: 100, estimatedRemainingMs: 500,
};
const completed = { type: "job.completed", totalRows: 30, durationMs: 1500, at: 9 };

describe("generation events", () => {
  beforeEach(() => {
    store().reset();
    store().startJob("j");
  });

  it("follow a table from pending to completed", () => {
    apply(started);
    expect(store().tableStats.u).toMatchObject({ status: "pending", rowsEstimated: 10 });
    apply({ type: "table.started", tableId: "u", tableName: "users", total: 10, at: 2 });
    expect(store()).toMatchObject({ currentTable: "users", tableStats: { u: { status: "running", startedAt: 2 }, o: { status: "pending" } } });
    apply(progress);
    expect(store().tableProgress).toEqual({ rows: 5, total: 10, percent: 50 });
    expect(store().overall).toMatchObject({ rowsGenerated: 5, rowsEstimated: 30, rowsPerSecond: 50 });
    apply({ type: "table.completed", tableId: "u", tableName: "users", rows: 10, durationMs: 200 });
    expect(store().tableStats.u).toMatchObject({ status: "completed", rowsGenerated: 10 });
  });

  it("accept a table the start event did not list", () => {
    apply(progress, { type: "table.started", tableId: "x", tableName: "x", total: 1, at: 1 });
    apply({ type: "table.completed", tableId: "y", tableName: "y", rows: 3, durationMs: 1 });
    expect(store().tableStats).toMatchObject({ u: { rowsGenerated: 5 }, x: { status: "running" }, y: { status: "completed", rowsGenerated: 3 } });
  });

  it("do not divide by zero", () => {
    apply({ ...progress, totalInTable: 0, totalOverall: 0 });
    expect([store().tableProgress?.percent, store().overall.percent]).toEqual([0, 0]);
  });

  it("completion fills in every table, even with no progress in between", () => {
    const exportInfo = { format: "SQL", fileName: "f", fileSizeBytes: 1, downloadUrl: "/d" };
    apply(started, { ...completed, exportInfo });
    expect(store()).toMatchObject({
      status: "completed", currentTable: null, exportInfo, overall: { percent: 100, rowsGenerated: 30 },
      tableStats: { u: { status: "completed", rowsGenerated: 10 }, o: { status: "completed", rowsGenerated: 20 } },
    });
  });

  it("failure and cancellation are logged", () => {
    apply({ type: "job.failed", error: { code: "E", message: "boom" }, at: 1 });
    expect(store()).toMatchObject({ status: "failed", errorInfo: { code: "E" } });
    expect(store().log.at(-1)).toEqual({ ts: 1, level: "error", message: "E: boom" });
    apply({ type: "job.cancelled", at: 2 });
    expect(store().status).toBe("cancelled");
    expect(store().log.at(-1)?.level).toBe("warn");
  });

  it("a new job starts clean but keeps the chosen row counts", () => {
    store().setTableRowCount("u", 7);
    apply(started, { type: "job.failed", error: { code: "E", message: "boom" }, at: 1 });
    store().startJob("j2");
    expect(store()).toMatchObject({ jobId: "j2", status: "connecting", errorInfo: null, tableStats: {}, overall: { percent: 0 } });
    expect(store().log).toHaveLength(1);
    expect([store().getTableRowCount("u"), store().getTableRowCount("other")]).toEqual([7, 100]);
  });
});
