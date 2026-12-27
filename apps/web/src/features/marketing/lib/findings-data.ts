// Real answers of Relatrix, saved so that the public pages need no API.

export type Risk = "safe" | "may_fail" | "loses_data";

/** An edited shop, compared with the version before it. */
export const CHANGES: Array<{ table: string; summary: string; risk: Risk; warning?: string; sql: string }> = [
  { table: "customers", summary: "Rename full_name to name", risk: "safe", warning: "Queries that use the old name will stop working.", sql: `ALTER TABLE "customers" RENAME COLUMN "full_name" TO "name";` },
  { table: "customers", summary: "Make city required", risk: "may_fail", warning: "Refused if a row has no value for it.", sql: `ALTER TABLE "customers" ALTER COLUMN "city" SET NOT NULL;` },
  { table: "products", summary: "Change stock from INTEGER to BIGINT", risk: "safe", sql: `ALTER TABLE "products" ALTER COLUMN "stock" DROP DEFAULT;\nALTER TABLE "products" ALTER COLUMN "stock" TYPE BIGINT USING "stock"::BIGINT;\nALTER TABLE "products" ALTER COLUMN "stock" SET DEFAULT 0;` },
  { table: "orders", summary: "Add gift_note (TEXT)", risk: "safe", sql: `ALTER TABLE "orders" ADD COLUMN "gift_note" TEXT;` },
  { table: "orders", summary: "Drop shipping", risk: "loses_data", warning: "Deletes the values this column holds in every row.", sql: `ALTER TABLE "orders" DROP COLUMN "shipping";` },
];

/** A query test of the shop: 1,000 rows in each of 5 tables, then 10 and 100 times that. Times in milliseconds. */
export const QUERY_SIZES = [
  { scale: 1, rows: 5_000 },
  { scale: 10, rows: 50_000 },
  { scale: 100, rows: 500_000 },
] as const;
export const QUERIES: Array<{ asks: string; sql: string; ms: [number, number, number]; withIndex?: number }> = [
  { asks: "The latest paid orders", sql: "SELECT * FROM orders WHERE status = 'paid'\nORDER BY placed_at DESC LIMIT 20", ms: [0.17, 0.79, 6.42], withIndex: 0.04 },
  { asks: "One customer", sql: "SELECT * FROM customers WHERE id = 5", ms: [0.04, 0.04, 0.03] },
  { asks: "What a customer bought", sql: "SELECT p.product_name, SUM(i.quantity)\nFROM order_items i JOIN products p … JOIN orders o …\nWHERE o.customer_id = 7 GROUP BY 1", ms: [0.06, 0.07, 0.05] },
];
export const INDEX = { sql: `CREATE INDEX "idx_orders_placed_at"\n  ON "orders" ("placed_at");`, size: "688 KB" };

export const ACTIONS = ["read", "add", "change", "delete", "give away"] as const;
/** A tenant check of the SaaS example with rules on two tables, one of them with a hole. */
export const TENANTS: Array<{ table: string; path: string; leaks: Array<(typeof ACTIONS)[number]> }> = [
  { table: "workspaces", path: "the tenants", leaks: [] },
  { table: "members", path: "→ workspaces", leaks: ["add"] },
  { table: "subscriptions", path: "→ workspaces", leaks: ["read", "add", "change", "delete", "give away"] },
  { table: "invoices", path: "→ subscriptions → workspaces", leaks: ["read", "add", "change", "delete", "give away"] },
  { table: "invoice_lines", path: "→ invoices → subscriptions → workspaces", leaks: ["read", "add", "change", "delete", "give away"] },
];

/** Some of the values that "difficult data" mixes in, as the generator writes them. */
export const DIFFICULT: Array<{ label: string; test: string; value: string }> = [
  { label: "One long word", test: "One very long word that cannot wrap", value: "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen".repeat(2) },
  { label: "Right to left", test: "Right-to-left text with numbers and brackets", value: "שלום (123) עולם – ABC" },
  { label: "Emoji", test: "Emoji made of several characters", value: "👩‍👩‍👧‍👦 🏳️‍🌈 👍🏽" },
  { label: "Stacked accents", test: "Letters with stacked accents", value: "Z̷̢a̶̛l̵͝g̸̈o̷͠" },
  { label: "HTML", test: "HTML that must be shown, not run", value: "<script>alert(1)</script>" },
  { label: "Quotes", test: "Quotes, a backslash and a semicolon", value: `O'Brien "Bob" \\ ; --` },
  { label: "The word NULL", test: "The word NULL", value: "NULL" },
  { label: "Nothing", test: "Empty text, which is not the same as no value", value: "" },
];

/** What the relatrix command prints for the recipe of a small shop. */
export const TERMINAL: Array<{ command: string; output: string[] }> = [
  { command: "relatrix seed relatrix.json", output: ["     12  customers", "     10  products", "     48  orders", "    110  order_items", "     50  payments"] },
  { command: "relatrix check relatrix.json", output: ["ok     What is the total of Orders in each month?", "       It grows 8% a month."] },
];
/** The first rows of `customers` that it makes, on every computer. */
export const FIRST_ROWS = [
  ["1", "Mrs. Raegan Rempel", "Natashastad"],
  ["2", "Conner Ryan-Weimann V", "Anikaworth"],
  ["3", "Skyla Altenwerth", "Oberbrunnerstead"],
  ["4", "Ayla Terry", "Lake Pat"],
];

/** Part of the files for the orders table of the same shop. */
export const CODE = {
  prisma: {
    file: "prisma/schema.prisma",
    text: `model Orders {
  id Int @id @default(autoincrement())
  customer_id Int
  status String @db.VarChar(255)
  total Decimal @db.Decimal(10, 2)
  placed_at DateTime @default(now()) @db.Timestamptz(6)
  …
  customer Customers @relation("link1", fields: [customer_id], …)
  orderItems OrderItems[] @relation("link2")

  @@map("orders")
}`,
  },
  drizzle: {
    file: "schema.ts",
    text: `export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').notNull()
    .references((): AnyPgColumn => customers.id, { onDelete: 'restrict' }),
  status: varchar('status', { length: 255 }).notNull(),
  total: numeric('total', { precision: 10, scale: 2 }).notNull(),
  placedAt: timestamp('placed_at', { withTimezone: true })
    .notNull().default(sql\`now()\`),
  …
});`,
  },
} as const;
