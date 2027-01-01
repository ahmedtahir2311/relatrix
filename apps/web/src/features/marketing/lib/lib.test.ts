import { GENERATION_LOCALES, MAX_ROWS_PER_JOB, MAX_SEED_FILE_ROWS, buildTemplate, startGenerationSchema } from "@relatrix/contracts";
import { generate } from "@relatrix/engine";
import { describe, expect, it } from "vitest";
import { MAX_VERSIONS } from "@relatrix/contracts";
import { VERSION } from "@/lib/site";
import packageJson from "../../../../package.json";
import { LANES, TOTAL_ROWS, jobAt, laneSpan } from "./job";
import { RECEIPT } from "./receipt";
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
  it("the newest 50 versions of a design", () => expect(MAX_VERSIONS).toBe(50));
  it("the version in package.json", () => expect(packageJson.version).toBe(`${VERSION}.0`));
  it("18 languages and regions", () => expect(Object.keys(GENERATION_LOCALES)).toHaveLength(18));

  it("up to 100,000 rows per table", () => {
    const id = "3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f";
    const rows = (n: number) => startGenerationSchema.safeParse({ schemaId: id, tableRowCounts: { [id]: n } }).success;
    expect([rows(100_000), rows(100_001)]).toEqual([true, false]);
  });
});

it("at most 500,000 rows a job, and 5,000 in a seed file", () => expect([MAX_ROWS_PER_JOB, MAX_SEED_FILE_ROWS]).toEqual([500_000, 5_000]));

describe("the receipt", () => {
  it("is an order the generator makes", () => {
    const shop = buildTemplate("shop");
    const count: Record<string, number> = { customers: 12, products: 10, orders: 48, order_items: 120, payments: 50 };
    const { data } = generate(shop as never, {
      rows: Object.fromEntries(shop.tables.map((t) => [t.id!, count[t.name]])),
      seed: 42,
      today: new Date("2026-12-27T00:00:00Z"),
    });
    const rows = (name: string) => data.get(shop.tables.find((t) => t.name === name)!.id!)! as Array<Record<string, unknown>>;
    const order = rows("orders").find((o) => o.id === RECEIPT.id)!;
    expect(order).toMatchObject({ subtotal: RECEIPT.subtotal, tax: RECEIPT.tax, shipping: RECEIPT.shipping, total: RECEIPT.total });
    expect(rows("customers").find((c) => c.id === order.customer_id)).toMatchObject({ full_name: RECEIPT.customer });
    expect(rows("payments").find((p) => p.order_id === order.id)).toMatchObject({ amount: RECEIPT.total, method: RECEIPT.method });
    expect(rows("order_items").filter((i) => i.order_id === order.id).map((i) => [rows("products").find((p) => p.id === i.product_id)!.product_name, i.quantity, i.unit_price, i.line_total])).toEqual(RECEIPT.lines);
  });

  it("adds up", () => {
    const cents = (n: number) => Math.round(n * 100);
    expect(RECEIPT.lines.reduce((n, l) => n + cents(l[3]), 0)).toBe(cents(RECEIPT.subtotal));
    expect(cents(RECEIPT.subtotal) + cents(RECEIPT.tax) + cents(RECEIPT.shipping)).toBe(cents(RECEIPT.total));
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
