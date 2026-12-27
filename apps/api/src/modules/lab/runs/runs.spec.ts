import type { TableDef } from '@relatrix/engine';
import { candidatesFor, type PlanNode } from './queries';
import { adviceFor, rowChecks, saferSteps } from './safer-steps';

describe('saferSteps', () => {
  const tables = new Set(['orders', 'odd "one"']);
  it('splits what blocks into steps that do not', () => {
    const steps = saferSteps([
      'ALTER TABLE "orders" ADD CONSTRAINT "fk" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE;',
      'CREATE INDEX "i" ON "orders" ("user_id");',
      'ALTER TABLE "odd ""one""" ADD CONSTRAINT "u" UNIQUE ("a");',
      'ALTER TABLE "orders" ALTER COLUMN "a" SET NOT NULL;',
      'ALTER TABLE "orders" ADD COLUMN "b" INTEGER;',
    ], tables);
    expect(steps).toEqual([
      'ALTER TABLE "orders" ADD CONSTRAINT "fk" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE NOT VALID;',
      'ALTER TABLE "orders" VALIDATE CONSTRAINT "fk";',
      'CREATE INDEX CONCURRENTLY "i" ON "orders" ("user_id");',
      'CREATE UNIQUE INDEX CONCURRENTLY "u" ON "odd ""one""" ("a");',
      'ALTER TABLE "odd ""one""" ADD CONSTRAINT "u" UNIQUE USING INDEX "u";',
      'ALTER TABLE "orders" ADD CONSTRAINT "nn_orders_a" CHECK ("a" IS NOT NULL) NOT VALID;',
      'ALTER TABLE "orders" VALIDATE CONSTRAINT "nn_orders_a";',
      'ALTER TABLE "orders" ALTER COLUMN "a" SET NOT NULL;',
      'ALTER TABLE "orders" DROP CONSTRAINT "nn_orders_a";',
      'ALTER TABLE "orders" ADD COLUMN "b" INTEGER;',
    ]);
  });
  it('has nothing to offer for new tables, or when nothing can be split', () => {
    expect(saferSteps(['CREATE INDEX "i" ON "new" ("a");', 'ALTER TABLE "orders" DROP COLUMN "a";'], tables)).toBeNull();
  });
  it('gives advice where no step helps', () => {
    expect(adviceFor(['ALTER TABLE "orders" ALTER COLUMN "total" TYPE BIGINT USING "total"::BIGINT;', 'ALTER TABLE "orders" DROP COLUMN "a";'])).toEqual([expect.stringContaining('orders.total')]);
  });
});

describe('rowChecks', () => {
  it('asks about the database as it is, before any rename', () => {
    const checks = rowChecks([
      'ALTER TABLE "users" RENAME TO "customers";',
      'ALTER TABLE "customers" RENAME COLUMN "mail" TO "email";',
      'ALTER TABLE "customers" ALTER COLUMN "email" SET NOT NULL;',
      'ALTER TABLE "customers" ALTER COLUMN "brand_new" SET NOT NULL;',
      'ALTER TABLE "orders" ADD CONSTRAINT "fk" FOREIGN KEY ("user_id") REFERENCES "customers" ("id") ON DELETE CASCADE;',
    ], new Map([['users', new Set(['id', 'mail'])], ['orders', new Set(['user_id'])]]));
    expect(checks.map((c) => [c.table, c.column, c.rule])).toEqual([['users', 'mail', 'is required'], ['orders', 'user_id', 'is in users']]);
    expect(checks[0].sql).toBe('SELECT count(*) AS n FROM "users" WHERE "mail" IS NULL');
    expect(checks[1].sql).toContain('parent."id" = child."user_id"');
  });
});

describe('candidatesFor', () => {
  const table = (name: string, ...columns: string[]) => ({ id: name, name, displayName: name, columns: columns.map((c) => ({ id: c, name: c })) }) as unknown as TableDef;
  const tables = [table('orders', 'id', 'status', 'customer_id', 'placed_at', 'total'), table('customers', 'id', 'city')];
  const of = (plan: PlanNode) => candidatesFor(plan, tables).map((c) => `${c.table}(${c.columns.join()})`);

  it('puts what is compared with = first, then what is sorted by', () => {
    const scan: PlanNode = { 'Node Type': 'Seq Scan', 'Relation Name': 'orders', Alias: 'o', Filter: "((o.total > '5'::numeric) AND ((o.status)::text = 'paid'::text))" };
    expect(of({ 'Node Type': 'Sort', 'Sort Key': ['o.placed_at DESC'], Plans: [scan] })[0]).toBe('orders(status,placed_at)');
    expect(of(scan)).toEqual(['orders(status,total)', 'orders(status)', 'orders(total)']);
  });
  it('looks at both sides of a join, and at a sort alone', () => {
    const join: PlanNode = { 'Node Type': 'Hash Join', 'Hash Cond': '(o.customer_id = c.id)', Plans: [{ 'Node Type': 'Seq Scan', 'Relation Name': 'orders', Alias: 'o' }, { 'Node Type': 'Seq Scan', 'Relation Name': 'customers', Alias: 'c' }] };
    expect(of(join)).toEqual(['orders(customer_id)', 'customers(id)']);
    expect(of({ 'Node Type': 'Sort', 'Sort Key': ['placed_at'], Plans: [{ 'Node Type': 'Seq Scan', 'Relation Name': 'orders', Alias: 'orders' }] })).toEqual(['orders(placed_at)']);
  });
  it('does not take a column for part of another name', () => {
    expect(of({ 'Node Type': 'Seq Scan', 'Relation Name': 'orders', Alias: 'orders', Filter: "(old_status_total = 'x')" })).toEqual([]);
  });
});
