import { buildTemplate, type Fact, type SchemaTemplate } from '@relatrix/contracts';
import type { Design } from '../types';
import { FactError } from './facts';
import { generate, planGeneration } from './run';

// That a database gives the same answers is tested in apps/api/test/integration/data.int-spec.ts

type Row = Record<string, unknown>;
const TODAY = new Date('2026-06-15T00:00:00Z');

function template(name: SchemaTemplate) {
  let n = 0;
  const design = buildTemplate(name, () => `id${n++}`) as unknown as Design;
  const id = (path: string): string => {
    const [t, c] = path.split('.');
    const table = design.tables.find((x) => x.name === t)!;
    return c ? table.columns.find((x) => x.name === c)!.id : table.id;
  };
  return { design, id };
}
function run(name: SchemaTemplate, facts: (id: (path: string) => string) => Fact[], rows: Record<string, number>, seed = 1) {
  const { design, id } = template(name);
  const options = { seed, today: TODAY, facts: facts(id), rows: Object.fromEntries(design.tables.map((t) => [t.id, rows[t.name] ?? 100])) };
  const { data, report } = generate(design, options);
  return { rows: Object.fromEntries(design.tables.map((t) => [t.name, data.get(t.id)!])) as Record<string, Row[]>, answers: report('postgresql').answers };
}
const cents = (v: unknown): number => Math.round(Number(v) * 100);
const time = (v: unknown): number => Date.parse(v as string);
const SHOP = { customers: 80, products: 20, orders: 300, order_items: 700, payments: 320 };
const growth = (percent: number, months: number) => (id: (p: string) => string): Fact[] => [{ type: 'growth', tableId: id('orders'), amountColumnId: id('orders.total'), percent, months }];

describe('growth', () => {
  it.each([[8, 12, 1], [8, 12, 2], [-10, 6, 3], [0, 3, 4], [100, 6, 5], [35, 24, 6]])('%i%% over %i months, to the cent (seed %i)', (percent, months, seed) => {
    const { rows, answers } = run('shop', growth(percent, months), SHOP, seed);
    const actual = new Map<string, number>();
    for (const o of rows.orders) actual.set((o.placed_at as string).slice(0, 7), (actual.get((o.placed_at as string).slice(0, 7)) ?? 0) + cents(o.total));
    expect(answers[0].rows.map(([m, v]) => [m, cents(v)])).toEqual([...actual].sort());
    expect(answers[0].rows).toHaveLength(months);
    expect(answers[0].rows.at(-1)![0]).toBe('2026-05');
    // Each month is the first one grown, to the cent
    const first = cents(answers[0].rows[0][1]);
    const wanted = first * (1 + percent / 100) ** (months - 1);
    expect(Math.abs(cents(answers[0].rows.at(-1)![1]) - wanted)).toBeLessThanOrEqual((1 + percent / 100) ** (months - 1) + 1);
  });

  it('leaves everything else true', () => {
    const { rows } = run('shop', growth(20, 10), SHOP);
    for (const i of rows.order_items) {
      expect(cents(i.line_total)).toBe(cents(Number(i.quantity) * Number(i.unit_price)));
      expect(i.unit_price as number).toBeGreaterThan(0);
    }
    let taxOff = 0;
    for (const o of rows.orders) {
      const sum = (list: Row[], c: string) => list.filter((r) => r.order_id === o.id).reduce((n, r) => n + cents(r[c]), 0);
      expect(cents(o.subtotal)).toBe(sum(rows.order_items, 'line_total'));
      expect(cents(o.total)).toBe(cents(o.subtotal) + cents(o.tax) + cents(o.shipping));
      expect(sum(rows.payments, 'amount')).toBe(cents(o.total));
      if (Math.abs(cents(o.tax) - cents(Number(o.subtotal) * 0.1)) > 0) taxOff++;
      const customer = rows.customers.find((c) => c.id === o.customer_id)!;
      expect(time(o.placed_at)).toBeGreaterThanOrEqual(time(customer.created_at));
      if (o.delivered_at) expect(time(o.delivered_at)).toBeGreaterThan(time(o.placed_at));
    }
    expect(taxOff).toBeLessThanOrEqual(10);
  });

  it('counts rows, and grows a plain amount', () => {
    const { answers } = run('shop', (id) => [{ type: 'growth', tableId: id('orders'), amountColumnId: null, percent: 10, months: 5 }], SHOP);
    expect(answers[0].rows.reduce((n, r) => n + Number(r[1]), 0)).toBe(300);
    expect(answers[0].sql).toContain('COUNT(*)');
  });

  it('works through the parents of parents, and past those that ended', () => {
    const { rows } = run('saas', (id) => [{ type: 'growth', tableId: id('invoices'), amountColumnId: id('invoices.total'), percent: 5, months: 12 }], { workspaces: 30, subscriptions: 40, invoices: 200, invoice_lines: 400 });
    for (const i of rows.invoices) {
      const s = rows.subscriptions.find((x) => x.id === i.subscription_id)!;
      expect(time(i.issued_at)).toBeGreaterThanOrEqual(time(s.started_at));
      if (s.cancelled_at) expect(time(s.cancelled_at)).toBeGreaterThanOrEqual(time(i.issued_at));
    }
  });
});

describe('the other facts', () => {
  it.each([1, 2, 3, 4])('an exact share leaves (seed %i)', (seed) => {
    const { rows, answers } = run('saas', (id) => [{ type: 'share', tableId: id('subscriptions'), columnId: id('subscriptions.cancelled_at'), percent: 5 }], { subscriptions: 200 }, seed);
    expect(rows.subscriptions.filter((s) => s.cancelled_at).length).toBe(10);
    for (const s of rows.subscriptions) if (s.cancelled_at) expect(time(s.cancelled_at)).toBeGreaterThanOrEqual(time(s.started_at));
    expect(answers[0].rows).toEqual([['10', '200']]);
  });

  it.each([5, 30, 80])('one product has %i%% of the lines, and is the only one to', (percent) => {
    const { rows, answers } = run('shop', (id) => [{ type: 'top', linkColumnId: id('order_items.product_id'), percent }], { ...SHOP, products: 40, order_items: 600 });
    const counts = new Map<unknown, number>();
    for (const i of rows.order_items) counts.set(i.product_id, (counts.get(i.product_id) ?? 0) + 1);
    const [[best, most], [, second]] = [...counts].sort((a, b) => b[1] - a[1]);
    expect(most).toBe(6 * percent);
    expect(second).toBeLessThan(most);
    expect(answers[0].rows).toEqual([[String(best), String(most)]]);
    for (const i of rows.order_items) expect(i.unit_price).toBe(rows.products.find((p) => p.id === i.product_id)!.price);
  });

  it.each([1, 2, 3])('payments entered twice (seed %i)', (seed) => {
    const { rows, answers } = run('shop', (id) => [{ type: 'duplicate', tableId: id('payments'), count: 3 }], SHOP, seed);
    expect(rows.payments).toHaveLength(323);
    expect(answers[0].rows).toHaveLength(3);
    for (const [first, again] of answers[0].rows) {
      const [a, b] = [first, again].map((k) => rows.payments.find((p) => String(p.id) === k)!);
      expect({ ...b, id: a.id, paid_at: a.paid_at }).toEqual(a);
      expect(time(b.paid_at) - time(a.paid_at)).toBeLessThanOrEqual(60_000);
    }
  });

  it.each([1, 2, 3])('a burst from one customer (seed %i)', (seed) => {
    const { rows, answers } = run('shop', (id) => [{ type: 'burst', linkColumnId: id('orders.customer_id'), count: 12 }], SHOP, seed);
    expect(answers[0].rows).toHaveLength(1);
    expect(answers[0].rows[0][2]).toBe('12');
    for (const o of rows.orders) expect(time(o.placed_at)).toBeGreaterThanOrEqual(time(rows.customers.find((c) => c.id === o.customer_id)!.created_at));
  });

  it.each([1, 2, 3])('exactly one missing day (seed %i)', (seed) => {
    const { rows, answers } = run('shop', (id) => [{ type: 'missing_day', tableId: id('orders') }], SHOP, seed);
    const days = new Set(rows.orders.map((o) => (o.placed_at as string).slice(0, 10)));
    const [first, last] = [[...days].sort()[0], [...days].sort().at(-1)!];
    expect(days.size).toBe((time(last) - time(first)) / 86_400_000);
    expect(days.has(answers[0].rows[0][0])).toBe(false);
  });

  it('several at once', () => {
    const { answers, rows } = run('shop', (id) => [
      ...growth(8, 12)(id),
      { type: 'top', linkColumnId: id('order_items.product_id'), percent: 25 },
      { type: 'share', tableId: id('orders'), columnId: id('orders.delivered_at'), percent: 60 },
      { type: 'duplicate', tableId: id('payments'), count: 1 },
    ], SHOP);
    expect(answers.map((a) => a.type)).toEqual(['growth', 'top', 'share', 'duplicate']);
    expect(rows.orders.filter((o) => o.delivered_at)).toHaveLength(180);
  });
});

describe('facts that cannot be', () => {
  const refuse = (name: SchemaTemplate, facts: (id: (p: string) => string) => Fact[], rows: Record<string, number> = {}) => () => {
    const { design, id } = template(name);
    planGeneration(design, { facts: facts(id), today: TODAY, rows: Object.fromEntries(design.tables.map((t) => [t.id, rows[t.name] ?? 100])) });
  };
  it.each<[string, SchemaTemplate, (id: (p: string) => string) => Fact[], RegExp, Record<string, number>?]>([
    ['too few rows for the months', 'shop', growth(8, 24), /at least 24 rows/, { orders: 10, customers: 10, order_items: 10, payments: 10 }],
    ['an amount worked out from others', 'shop', (id) => [{ type: 'growth', tableId: id('payments'), amountColumnId: id('payments.amount'), percent: 5, months: 3 }], /worked out from other columns/],
    ['a table without dates', 'shop', (id) => [{ type: 'missing_day', tableId: id('products') }], /no date column/],
    ['a required date', 'shop', (id) => [{ type: 'share', tableId: id('orders'), columnId: id('orders.placed_at'), percent: 5 }], /may be empty/],
    ['more than the relationship allows', 'shop', (id) => [{ type: 'burst', linkColumnId: id('orders.customer_id'), count: 50 }], /at most 40/],
    ['a joining table', 'school', (id) => [{ type: 'top', linkColumnId: id('enrollments.course_id'), percent: 30 }], /joins two tables/],
    ['a share that cannot be the most', 'shop', (id) => [{ type: 'top', linkColumnId: id('order_items.product_id'), percent: 1 }], /can't be the most/, { products: 3 }],
    ['the same row twice in lines', 'shop', (id) => [{ type: 'duplicate', tableId: id('order_items'), count: 1 }], /added up/],
    ['the same row twice where one column is unique', 'shop', (id) => [{ type: 'duplicate', tableId: id('customers'), count: 1 }], /same row twice/],
    ['two facts about the dates of one table', 'shop', (id) => [...growth(5, 3)(id), { type: 'missing_day', tableId: id('orders') }], /already has a fact/],
    ['dates of a table and of one above it', 'shop', (id) => [...growth(5, 3)(id), { type: 'missing_day', tableId: id('payments') }], /depends on/],
    ['a table that is gone', 'shop', () => [{ type: 'missing_day', tableId: 'gone' }], /no longer there/],
  ])('%s', (_name, schema, facts, message, rows) => {
    expect(refuse(schema, facts, rows)).toThrow(FactError);
    expect(refuse(schema, facts, rows)).toThrow(message);
  });
});
