import { describe, expect, it, beforeEach } from "vitest";
import { useGenerationStore } from "./generation.store";

describe("generation store", () => {
  beforeEach(() => useGenerationStore.getState().reset());

  it("startJob sets status to connecting", () => {
    useGenerationStore.getState().startJob("job_1");
    expect(useGenerationStore.getState().status).toBe("connecting");
    expect(useGenerationStore.getState().jobId).toBe("job_1");
  });

  it("applies job.started, progress and job.completed", () => {
    const s = useGenerationStore.getState();
    s.startJob("job_1");
    s.applyEvent({
      type: "job.started",
      jobId: "job_1",
      totalRows: 100,
      insertOrder: ["t1"],
      perTable: { t1: { tableName: "users", total: 100 } },
      startedAt: 0,
    });
    expect(useGenerationStore.getState().status).toBe("running");
    s.applyEvent({
      type: "progress",
      jobId: "job_1",
      tableId: "t1",
      tableName: "users",
      rowsInTable: 50,
      totalInTable: 100,
      rowsOverall: 50,
      totalOverall: 100,
      rowsPerSecond: 100,
      elapsedMs: 500,
      estimatedRemainingMs: 500,
    });
    expect(useGenerationStore.getState().overall.percent).toBe(50);
    s.applyEvent({
      type: "job.completed",
      jobId: "job_1",
      totalRows: 100,
      durationMs: 1000,
      at: 1000,
    });
    expect(useGenerationStore.getState().status).toBe("completed");
  });
});
