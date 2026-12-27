import { GENERATION_LOCALES, startGenerationSchema } from "@relatrix/contracts";
import { describe, expect, it } from "vitest";
import { LANES, TOTAL_ROWS, jobAt, laneSpan } from "./job";
import { LANGUAGES, SAMPLES } from "./sample-data";

describe("sample data", () => {
  it.each(SAMPLES)("seed $seed: 48 orders, 12 customers, no loose ends", ({ customers, orders }) => {
    expect([customers.length, orders.length]).toEqual([12, 48]);
    for (const [customer, total] of orders) {
      expect(customers[customer - 1]).toBeDefined();
      expect(total).toBeGreaterThan(0);
    }
  });

  it("shows only languages the product offers", () => {
    const offered = Object.keys(GENERATION_LOCALES).map((l) => l.replace("_", "-"));
    for (const { lang, rows } of LANGUAGES) {
      expect(offered).toContain(lang);
      expect(rows).toHaveLength(3);
    }
  });
});

// The pages state these numbers in words
describe("claims on the public pages", () => {
  it("18 languages and regions", () => expect(Object.keys(GENERATION_LOCALES)).toHaveLength(18));

  it("up to 100,000 rows per table", () => {
    const id = "3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f";
    const rows = (n: number) => startGenerationSchema.safeParse({ schemaId: id, tableRowCounts: { [id]: n } }).success;
    expect([rows(100_000), rows(100_001)]).toEqual([true, false]);
  });
});

describe("job replay", () => {
  it("fills one table at a time, in order", () => {
    expect(jobAt(0)).toMatchObject({ rows: [0, 0, 0, 0], total: 0, status: "Filling customers" });
    expect(jobAt(62)).toMatchObject({ rows: [12, 20, 48, 57], status: "Filling order_items from the rows in orders and products" });
    expect(jobAt(95)).toMatchObject({ total: TOTAL_ROWS, status: "Writing the SQL file" });
    expect(jobAt(100).status).toMatch(/^Done\. 200 rows/);
    for (let p = 0; p <= 100; p++) {
      const { rows, total } = jobAt(p);
      expect(rows.reduce((a, b) => a + b)).toBe(total);
      rows.forEach((made, i) => made > 0 && expect(rows.slice(0, i)).toEqual(LANES.slice(0, i).map((l) => l.rows)));
    }
  });

  it("lays the lanes end to end", () => {
    LANES.forEach((_, i) => i > 0 && expect(laneSpan(i).start).toBeCloseTo(laneSpan(i - 1).start + laneSpan(i - 1).width));
    expect(laneSpan(3).start + laneSpan(3).width).toBeCloseTo(0.9);
  });
});
