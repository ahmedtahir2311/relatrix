"use client";

import { uid } from "@/lib/utils";
import { getMockDb } from "./db";
import type { GenerationTransport } from "@/api/ws";
import type { GenerationEvent } from "@/types/websocket.types";

/**
 * Mock generation transport. Inspects the queued job in the mock DB and emits
 * a realistic event sequence (job.started → table.started → progress* →
 * table.completed → job.completed) on a timer. Conforms to the GenerationEvent
 * protocol, so swapping to a real WS in the future requires no consumer changes.
 */
export const mockGenerationTransport: GenerationTransport = {
  subscribe(jobId, onEvent) {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = (fn: () => void, delay: number): void => {
      if (cancelled) return;
      timer = setTimeout(fn, delay);
    };

    const checkCancelled = (): boolean => {
      const j = getMockDb().jobs.find((x) => x.id === jobId);
      return j?.status === "cancelled";
    };
    const job = getMockDb().jobs.find((j) => j.id === jobId);
    if (!job) {
      schedule(() => {
        onEvent({
          type: "job.failed",
          jobId,
          error: { code: "NOT_FOUND", message: "Job not found" },
          at: Date.now(),
        });
      }, 60);
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
      };
    }

    const schema = getMockDb().schemas.find((s) => s.id === job.schemaId);
    if (!schema) {
      schedule(() => {
        onEvent({
          type: "job.failed",
          jobId,
          error: { code: "NOT_FOUND", message: "Schema not found" },
          at: Date.now(),
        });
      }, 60);
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
      };
    }

    const parentIds = new Set(schema.tables.map((t) => t.id));
    schema.relationships.forEach((r) => parentIds.delete(r.targetTableId));

    const perTableTotals: Record<string, number> = {};
    schema.tables.forEach((t) => {
      const isParent = parentIds.has(t.id);
      const incoming = schema.relationships.find((r) => r.targetTableId === t.id);
      const avg = incoming
        ? (incoming.minCardinality + incoming.maxCardinality) / 2
        : 1;
      perTableTotals[t.id] = isParent
        ? job.config.primaryRowCount
        : Math.round(avg * job.config.primaryRowCount);
    });

    const totalRows = Object.values(perTableTotals).reduce((s, v) => s + v, 0);
    const insertOrder = schema.tables.map((t) => t.id);
    const startedAt = Date.now();

    const send = (e: GenerationEvent): void => {
      if (!cancelled) onEvent(e);
    };

    schedule(() => {
      send({
        type: "job.started",
        jobId,
        totalRows,
        insertOrder,
        perTable: Object.fromEntries(
          schema.tables.map((t) => [
            t.id,
            { tableName: t.name, total: perTableTotals[t.id] },
          ]),
        ),
        startedAt,
      });
      runTable(0, 0);
    }, 250);

    function runTable(idx: number, rowsOverall: number): void {
      if (cancelled) return;
      if (checkCancelled()) {
        send({ type: "job.cancelled", jobId, at: Date.now() });
        return;
      }
      const tid = insertOrder[idx];
      if (!tid) {
        schedule(() => {
          send({
            type: "job.completed",
            jobId,
            totalRows,
            durationMs: Date.now() - startedAt,
            exportInfo: {
              format: job.config.exportFormat,
              fileName: `${schema.name}_seed_${uid("dl").replace("dl_", "")}.${job.config.exportFormat.toLowerCase()}`,
              sizeBytes: totalRows * 240,
              downloadUrl: "#mock-download",
            },
            at: Date.now(),
          });
        }, 220);
        return;
      }

      const table = schema.tables.find((t) => t.id === tid);
      const total = perTableTotals[tid];
      if (!table || total === 0) {
        runTable(idx + 1, rowsOverall);
        return;
      }

      const tStart = Date.now();
      send({
        type: "table.started",
        jobId,
        tableId: tid,
        tableName: table.name,
        total,
        at: tStart,
      });

      let rows = 0;
      const tick = (): void => {
        if (cancelled) return;
        if (checkCancelled()) {
          send({ type: "job.cancelled", jobId, at: Date.now() });
          return;
        }
        const step = Math.max(1, Math.round(total * 0.16));
        rows = Math.min(total, rows + step);
        const overall = rowsOverall + rows;
        const elapsedMs = Date.now() - startedAt;
        const rps = overall / Math.max(elapsedMs / 1000, 0.1);
        send({
          type: "progress",
          jobId,
          tableId: tid,
          tableName: table.name,
          rowsInTable: rows,
          totalInTable: total,
          rowsOverall: overall,
          totalOverall: totalRows,
          rowsPerSecond: rps,
          elapsedMs,
          estimatedRemainingMs: Math.round(((totalRows - overall) / Math.max(rps, 1)) * 1000),
        });
        if (rows < total) {
          schedule(tick, 480);
        } else {
          schedule(() => {
            send({
              type: "table.completed",
              jobId,
              tableId: tid,
              tableName: table.name,
              rows: total,
              durationMs: Date.now() - tStart,
            });
            runTable(idx + 1, rowsOverall + total);
          }, 220);
        }
      };

      schedule(tick, 220);
    }

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  },
};
