import { describe, expect, it } from "vitest";
import type { GenerationJob, SchemaSummary } from "@relatrix/contracts";
import { countByFormat, jobsByWeekdayAndHour, jobsPerDay, successRate, topSchemasByRows } from "./dashboard-stats";

function job(patch: Partial<GenerationJob> & { at?: Date } = {}): GenerationJob {
  const { at = new Date(2026, 11, 25, 12), ...rest } = patch;
  return {
    id: "job",
    schemaId: "a",
    status: "completed",
    createdAt: at.toISOString(),
    rowsGenerated: 0,
    config: { exportFormat: "SQL" },
    ...rest,
  } as GenerationJob;
}

describe("dashboard stats", () => {
  it("counts a late-evening job on its local day, and ends today", () => {
    const now = new Date(2026, 11, 25, 23, 50);
    const days = jobsPerDay([job({ at: new Date(2026, 11, 25, 23, 30) }), job({ at: new Date(2026, 11, 24, 0, 5) })], now);
    expect(days).toHaveLength(30);
    expect(days.at(-1)?.value).toBe(1);
    expect(days.at(-2)?.value).toBe(1);
  });

  it("ignores jobs older than the window", () => {
    const days = jobsPerDay([job({ at: new Date(2026, 9, 1) })], new Date(2026, 11, 25));
    expect(days.every((d) => d.value === 0)).toBe(true);
  });

  it("puts Monday first and Sunday last", () => {
    const matrix = jobsByWeekdayAndHour([
      job({ at: new Date(2026, 11, 21, 9) }), // a Monday
      job({ at: new Date(2026, 11, 27, 18) }), // a Sunday
    ]);
    expect(matrix[0][9]).toBe(1);
    expect(matrix[6][18]).toBe(1);
  });

  it("ranks schemas by rows, not by list order", () => {
    const schemas = [{ id: "a", name: "small" }, { id: "b", name: "big" }] as SchemaSummary[];
    const top = topSchemasByRows(schemas, [job({ rowsGenerated: 10 }), job({ schemaId: "b", rowsGenerated: 90 })]);
    expect(top.map((s) => s.label)).toEqual(["big", "small"]);
  });

  it("leaves unfinished jobs out of the success rate", () => {
    expect(successRate([job({ status: "running" })])).toBeNull();
    expect(successRate([job(), job({ status: "failed" }), job({ status: "running" })])).toBe(50);
  });

  it("counts every format", () => {
    expect(countByFormat([job(), job()])).toEqual({ SQL: 2, CSV: 0, JSON: 0, DIRECT_SEED: 0 });
  });
});
