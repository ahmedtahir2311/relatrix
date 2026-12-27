"use client";

import { getMockDb, saveMockDb } from "./db";
import type { GenerationEvent, GenerationTransport } from "@/features/generation";
import type { ExportFormat, GenerationExportInfo, GenerationJob } from "@relatrix/contracts";

const TICK_MS = 180;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Plays a job of the demo: the rows are made at once, in a thread, and the
 * progress is shown a table at a time so that there is something to follow.
 */
export const mockGenerationTransport: GenerationTransport = {
  subscribe(jobId, onEvent) {
    let stopped = false;
    const send = (event: GenerationEvent): void => {
      if (!stopped) onEvent(event);
    };
    void play(jobId, send, () => stopped).catch((err: Error) => {
      const error = { code: "GENERATION_ERROR", message: err.message };
      const job = find(jobId);
      if (job && !stopped) finish(job, { status: "failed", errorInfo: error });
      send({ type: "job.failed", jobId, error, at: Date.now() });
    });
    return () => {
      stopped = true;
    };
  },
};

const find = (jobId: string): GenerationJob | undefined => getMockDb().jobs.find((j) => j.id === jobId);

function finish(job: GenerationJob, patch: Partial<GenerationJob>): void {
  // Another tab may have changed the store, which reads everything anew
  Object.assign(find(job.id) ?? job, patch, { completedAt: new Date().toISOString() });
  saveMockDb();
}

async function play(jobId: string, send: (event: GenerationEvent) => void, isStopped: () => boolean): Promise<void> {
  await wait(60);
  const job = find(jobId);
  if (!job) {
    send({ type: "job.failed", jobId, error: { code: "NOT_FOUND", message: "Job not found" }, at: Date.now() });
    return;
  }
  const db = getMockDb();
  const tables = (db.designs[jobId] ?? db.schemas.find((s) => s.id === job.schemaId))?.tables ?? [];
  const names = new Map(tables.map((t) => [t.id, t.name]));
  const perTable = job.estimate?.perTable ?? {};
  const insertOrder = job.estimate?.insertOrder ?? tables.map((t) => t.id);
  const totalRows = job.rowsEstimated;
  const startedAt = Date.now();
  const isOver = (): boolean => isStopped() || job.status === "cancelled" || (find(jobId)?.status ?? "cancelled") === "cancelled";
  const started = (): void => send({
    type: "job.started", jobId, totalRows, insertOrder, startedAt,
    perTable: Object.fromEntries(insertOrder.map((id) => [id, { tableName: names.get(id) ?? id, total: perTable[id] ?? 0 }])),
  });

  // Opened again after it ended
  if (job.status === "completed" || job.status === "failed") {
    started();
    const at = Date.now();
    send(job.status === "completed"
      ? { type: "job.completed", jobId, totalRows: job.rowsGenerated, durationMs: 0, exportInfo: job.exportInfo ?? undefined, at }
      : { type: "job.failed", jobId, error: job.errorInfo ?? { code: "GENERATION_ERROR", message: "Generation failed" }, at });
    return;
  }

  // Imported here, because the engine is large and only the demo needs it
  const result = import("./generation").then(({ resultOf }) => resultOf(job));
  // Awaited at the end; until then a failure is not "unhandled"
  result.catch(() => undefined);
  if (job.status === "pending") Object.assign(job, { status: "running", startedAt: new Date(startedAt).toISOString() });
  started();

  let before = 0;
  for (const tableId of insertOrder) {
    const total = perTable[tableId] ?? 0;
    const tableName = names.get(tableId) ?? tableId;
    const tableStart = Date.now();
    if (total === 0) continue;
    if (isOver()) break;
    send({ type: "table.started", jobId, tableId, tableName, total, at: tableStart });
    for (const share of [0.25, 0.5, 0.75, 1]) {
      await wait(TICK_MS);
      if (isOver()) break;
      const rows = Math.round(total * share);
      const elapsedMs = Date.now() - startedAt;
      const rowsOverall = before + rows;
      const rowsPerSecond = rowsOverall / Math.max(elapsedMs / 1000, 0.1);
      send({
        type: "progress", jobId, tableId, tableName, rowsInTable: rows, totalInTable: total, rowsOverall, totalOverall: totalRows, rowsPerSecond, elapsedMs,
        estimatedRemainingMs: Math.round(((totalRows - rowsOverall) / Math.max(rowsPerSecond, 1)) * 1000),
      });
    }
    if (isOver()) break;
    before += total;
    send({ type: "table.completed", jobId, tableId, tableName, rows: total, durationMs: Date.now() - tableStart });
  }

  const made = isOver() ? null : await result;
  if (isOver() || !made) {
    send({ type: "job.cancelled", jobId, at: Date.now() });
    return;
  }
  const format = job.config.exportFormat;
  const exportInfo: GenerationExportInfo = {
    format, fileName: fileNameOf(job.schemaName, format), fileSizeBytes: made.file.size, downloadUrl: format === "DIRECT_SEED" ? "" : `/api/generation/jobs/${jobId}/export`,
    ...(format === "DIRECT_SEED" && { directSeed: { connectionId: job.config.connectionId ?? "", tablesSeeded: insertOrder.map((id) => names.get(id) ?? id), rowsInserted: made.rows } }),
  };
  finish(job, { status: "completed", rowsGenerated: made.rows, exportInfo });
  send({ type: "job.completed", jobId, totalRows: made.rows, durationMs: Date.now() - startedAt, exportInfo, at: Date.now() });
}

function fileNameOf(schemaName: string, format: ExportFormat): string {
  if (format === "DIRECT_SEED") return "";
  const extension = { SQL: "sql", JSON: "json", CSV: "zip" }[format];
  return `${schemaName.replace(/\s+/g, "_")}_${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`;
}
