import { SCHEMA_TEMPLATES, buildSample, buildTemplate, type SampleDesign, type SchemaTemplate } from '@relatrix/contracts';
import type { ColumnDef, RelationshipDef, TableDef } from '../types';
import { FakerEngine, formatSQL, topologicalSort, type GeneratedData } from './engine';
import { planRowCounts } from './parents';

type Row = Record<string, unknown>;
const NOW = new Date('2026-06-15T12:00:00Z');

function generate(tables: TableDef[], relationships: RelationshipDef[], counts: Record<string, number>, options: { seed?: number; realistic?: boolean } = {}) {
  const { seed = 7, realistic = true } = options;
  const engine = new FakerEngine(seed, 'en', { realistic, now: NOW });
  const sorted = topologicalSort(tables, relationships);
  const byName = new Map(tables.map((t) => [t.id, t.name]));
  const plan = planRowCounts(sorted, relationships, (id) => counts[byName.get(id)!] ?? 50, realistic);
  const data: GeneratedData = new Map();
  const all = new Map(tables.map((t) => [t.id, t]));
  for (const t of sorted) data.set(t.id, engine.generateTable(t, plan.counts[t.id], all, data, relationships));
  engine.finish(sorted, relationships, data);
  return { rows: Object.fromEntries(tables.map((t) => [t.name, data.get(t.id)!])) as Record<string, Row[]>, warnings: plan.warnings, sorted, data };
}

function template(name: SampleDesign, counts: Record<string, number>, options?: { seed?: number; realistic?: boolean }) {
  let n = 0;
  const newId = (): string => `id${n++}`;
  const { tables, relationships } = buildSample(name, newId);
  return generate(tables as TableDef[], relationships as RelationshipDef[], counts, options);
}

/** `col('id', 'SERIAL pk')`; a table is an object of these. */
function schema(tables: Record<string, Record<string, string>>, links: Record<string, [string, Partial<RelationshipDef>?]> = {}) {
  const defs: TableDef[] = Object.entries(tables).map(([name, columns]) => ({
    id: name, name, displayName: name,
    columns: Object.entries(columns).map(([column, text], position): ColumnDef => {
      const [dataType, ...flags] = text.split(' ');
      return {
        id: `${name}.${column}`, name: column, dataType: dataType as ColumnDef['dataType'], position, defaultValue: null, fakerProvider: null,
        isPrimaryKey: flags.includes('pk'), isUnique: flags.includes('unique'), isForeignKey: `${name}.${column}` in links,
        isNullable: !flags.includes('pk') && !flags.includes('required'),
      };
    }),
  }));
  const relationships: RelationshipDef[] = Object.entries(links).map(([from, [to, extra]]) => ({
    sourceTableId: from.split('.')[0], sourceColumnId: from, targetTableId: to.split('.')[0], targetColumnId: to, ...extra,
  }));
  return { defs, relationships };
}

const countBy = (rows: Row[], column: string): number[] => {
  const counts = new Map<unknown, number>();
  for (const r of rows) counts.set(r[column], (counts.get(r[column]) ?? 0) + 1);
  return [...counts.values()].sort((a, b) => b - a);
};
const time = (value: unknown): number => Date.parse(value as string);
const parentOf = (rows: Row[], id: unknown): Row => rows.find((r) => r.id === id)!;
const cents = (value: unknown): number => Math.round(Number(value) * 100);

describe('an online shop', () => {
  const { rows, warnings } = template('shop', { customers: 100, products: 40, orders: 300, order_items: 900, payments: 330 });

  it('orders after sign-up, ships after ordering, and nothing in the future', () => {
    for (const o of rows.orders) {
      expect(time(o.placed_at)).toBeGreaterThanOrEqual(time(parentOf(rows.customers, o.customer_id).created_at));
      if (o.shipped_at) expect(time(o.shipped_at)).toBeGreaterThan(time(o.placed_at));
      if (o.delivered_at) {
        expect(o.shipped_at).not.toBeNull();
        expect(time(o.delivered_at)).toBeGreaterThan(time(o.shipped_at));
      }
      for (const at of [o.placed_at, o.shipped_at, o.delivered_at]) if (at) expect(time(at)).toBeLessThanOrEqual(NOW.getTime());
    }
    for (const p of rows.payments) expect(time(p.paid_at)).toBeGreaterThanOrEqual(time(parentOf(rows.orders, p.order_id).placed_at));
  });

  it('has a status that says what the dates say', () => {
    expect(new Set(rows.orders.map((o) => o.status))).toEqual(new Set(['paid', 'shipped', 'delivered', 'returned']));
    for (const o of rows.orders) {
      expect([o.status, !!o.shipped_at, !!o.delivered_at]).toEqual([o.status, o.status !== 'paid', ['delivered', 'returned'].includes(o.status as string)]);
    }
  });

  it('adds up, to the cent', () => {
    for (const i of rows.order_items) {
      expect(i.unit_price).toBe(parentOf(rows.products, i.product_id).price);
      expect(cents(i.line_total)).toBe(cents(Number(i.quantity) * Number(i.unit_price)));
    }
    for (const o of rows.orders) {
      const sum = (list: Row[], column: string) => list.filter((r) => r.order_id === o.id).reduce((n, r) => n + cents(r[column]), 0);
      expect(cents(o.subtotal)).toBe(sum(rows.order_items, 'line_total'));
      expect(cents(o.total)).toBe(cents(o.subtotal) + cents(o.tax) + cents(o.shipping));
      expect(sum(rows.payments, 'amount')).toBe(cents(o.total));
    }
  });

  it('gives a few customers most of the orders, within the limits', () => {
    expect(warnings).toEqual([]);
    const perCustomer = countBy(rows.orders, 'customer_id');
    const topFifth = perCustomer.slice(0, 20).reduce((a, b) => a + b, 0);
    expect(topFifth / rows.orders.length).toBeGreaterThan(0.5);
    expect(perCustomer[0]).toBeLessThanOrEqual(40);
    const perOrder = countBy(rows.order_items, 'order_id');
    expect(perOrder).toHaveLength(300); // at least one each
    expect(perOrder[0]).toBeLessThanOrEqual(8);
  });

  it('numbers rows in the order they happened', () => {
    expect(rows.orders.map((o) => o.id)).toEqual(rows.orders.map((_, i) => i + 1));
    const times = rows.orders.map((o) => time(o.placed_at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('is the same for the same seed', () => {
    const again = (seed: number) => template('shop', { customers: 10 }, { seed }).rows;
    expect(again(3)).toEqual(again(3));
    expect(again(3)).not.toEqual(again(4));
  });
});

describe.each(Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[])('the %s template', (name) => {
  it.each([1, 2, 3])('gives rows a database accepts (seed %i)', (seed) => {
    let n = 0;
    const { tables, relationships } = buildTemplate(name, () => `id${n++}`);
    const { rows, sorted, data } = generate(tables as TableDef[], relationships as RelationshipDef[], {}, { seed });
    const defs = Object.fromEntries(sorted.map((t) => [t.name, t]));
    for (const [table, list] of Object.entries(rows)) {
      expect(list.length).toBeGreaterThan(0);
      for (const c of defs[table].columns) {
        if (!c.isNullable) expect([table, c.name, list.some((r) => r[c.name] === null || r[c.name] === undefined)]).toEqual([table, c.name, false]);
        if (c.isUnique) expect(new Set(list.map((r) => r[c.name])).size).toBe(list.length);
      }
      const key = defs[table].columns.filter((c) => c.isPrimaryKey);
      expect(new Set(list.map((r) => key.map((c) => r[c.name]).join())).size).toBe(list.length);
    }
    expect(formatSQL(sorted, data)).not.toMatch(/NaN|Infinity|undefined/);
  });
});

describe('other businesses', () => {
  it('SaaS: invoices add up, start with the subscription, and stop when it is cancelled', () => {
    const { rows } = template('saas', { workspaces: 40, invoices: 200, invoice_lines: 400 });
    for (const i of rows.invoices) {
      const lines = rows.invoice_lines.filter((l) => l.invoice_id === i.id);
      expect(cents(i.total)).toBe(lines.reduce((n, l) => n + cents(l.line_total), 0));
      const s = parentOf(rows.subscriptions, i.subscription_id);
      expect(time(i.issued_at)).toBeGreaterThanOrEqual(time(s.started_at));
      if (s.cancelled_at) expect(time(i.issued_at)).toBeLessThanOrEqual(time(s.cancelled_at));
      expect(time(i.due_date)).toBeGreaterThan(time(i.issued_at));
    }
    const cancelled = rows.subscriptions.filter((s) => s.cancelled_at).length;
    expect(cancelled).toBeLessThan(rows.subscriptions.length / 2);
    for (const p of rows.plans) if (p.code === 'free') expect(p.price).toBe(0);
  });

  it('clinic: patients are born first, and appointments last minutes', () => {
    const { rows } = template('clinic', { appointments: 150 });
    for (const p of rows.patients) expect(time(p.birth_date)).toBeLessThan(time(p.registered_at));
    for (const a of rows.appointments) {
      if (!a.ended_at) continue;
      const minutes = (time(a.ended_at) - time(a.started_at)) / 60_000;
      expect(minutes).toBeGreaterThanOrEqual(15);
      expect(minutes).toBeLessThanOrEqual(90);
    }
  });

  it('school: nobody takes a course twice, or enrolls before registering', () => {
    const { rows } = template('school', { students: 30, courses: 8, enrollments: 200 });
    expect(rows.enrollments.length).toBeGreaterThan(100);
    expect(new Set(rows.enrollments.map((e) => `${e.student_id} ${e.course_id}`)).size).toBe(rows.enrollments.length);
    for (const e of rows.enrollments) expect(time(e.enrolled_at)).toBeGreaterThanOrEqual(time(parentOf(rows.students, e.student_id).registered_at));
  });
});

describe('row counts the relationships allow', () => {
  const orders = (extra: Partial<RelationshipDef>, child = 'INTEGER required') =>
    schema({ users: { id: 'SERIAL pk' }, orders: { id: 'SERIAL pk', user_id: child } }, { 'orders.user_id': ['users.id', extra] });
  const run = ({ defs, relationships }: ReturnType<typeof schema>, counts: Record<string, number>, realistic = true) => generate(defs, relationships, counts, { realistic });

  it('adds rows when every parent needs some', () => {
    const { rows, warnings } = run(orders({ minCardinality: 3, maxCardinality: 5 }), { users: 10, orders: 10 });
    expect(countBy(rows.orders, 'user_id')).toEqual(Array(10).fill(3));
    expect(warnings).toEqual(['orders: 30 rows instead of 10, because every row of users needs at least 3.']);
  });

  it('leaves rows out that would go over the maximum', () => {
    const { rows, warnings } = run(orders({ maxCardinality: 2 }), { users: 10, orders: 50 });
    expect(countBy(rows.orders, 'user_id')).toEqual(Array(10).fill(2));
    expect(warnings).toEqual(['orders: 20 rows instead of 50, because a row of users can have at most 2.']);
  });

  it('or lets them have no parent, if they may', () => {
    const { rows, warnings } = run(orders({ maxCardinality: 2 }, 'INTEGER'), { users: 10, orders: 50 });
    expect(warnings).toEqual([]);
    expect(rows.orders.filter((o) => o.user_id === null)).toHaveLength(30);
  });

  it('takes the maximum of one that nobody chose as no limit', () => {
    expect(run(orders({ relationshipType: 'ONE_TO_MANY', minCardinality: 0, maxCardinality: 1 }), { users: 2, orders: 50 }).rows.orders).toHaveLength(50);
  });

  it.each([true, false])('gives nobody two in a one-to-one (realistic: %s)', (realistic) => {
    const both = [orders({ relationshipType: 'ONE_TO_ONE', maxCardinality: 1 }), orders({}, 'INTEGER required unique')];
    for (const s of both) {
      const { rows, warnings } = run(s, { users: 10, orders: 50 }, realistic);
      expect(countBy(rows.orders, 'user_id')).toEqual(Array(10).fill(1));
      expect(warnings).toHaveLength(1);
    }
  });

  it.each([true, false])('uses every pair once in a joining table (realistic: %s)', (realistic) => {
    const s = schema(
      { a: { id: 'SERIAL pk' }, b: { id: 'SERIAL pk' }, ab: { a_id: 'INTEGER pk', b_id: 'INTEGER pk' } },
      { 'ab.a_id': ['a.id'], 'ab.b_id': ['b.id'] },
    );
    const { rows, warnings } = run(s, { a: 6, b: 7, ab: 100 }, realistic);
    expect(new Set(rows.ab.map((r) => `${r.a_id} ${r.b_id}`)).size).toBe(42);
    expect(warnings).toEqual(['ab: 42 rows instead of 100, because each combination can be there only once.']);
  });

  it('leaves a table empty when asked, or when what it needs is empty', () => {
    const s = orders({ minCardinality: 3, maxCardinality: 5 });
    expect(run(s, { users: 10, orders: 0 }).rows.orders).toEqual([]);
    expect(run(s, { users: 0, orders: 10 })).toMatchObject({ rows: { orders: [] }, warnings: ['orders: 0 rows instead of 10, because users has no rows.'] });
  });

  it('ignores the limits when values are made on their own', () => {
    expect(run(orders({ minCardinality: 3, maxCardinality: 5 }), { users: 2, orders: 50 }, false)).toMatchObject({ warnings: [], rows: { orders: { length: 50 } } });
  });
});

describe('what it leaves alone', () => {
  it('a provider the user chose', () => {
    const { defs, relationships } = schema(
      { orders: { id: 'SERIAL pk', total: 'DECIMAL', created_at: 'TIMESTAMP', born: 'DATE' }, items: { id: 'SERIAL pk', order_id: 'INTEGER', quantity: 'INTEGER', price: 'DECIMAL' } },
      { 'items.order_id': ['orders.id', { maxCardinality: 9 }] },
    );
    for (const c of defs[0].columns.slice(1)) c.fakerProvider = c.name === 'total' ? 'list:5' : 'list:2001-01-01';
    const { rows } = generate(defs, relationships, {});
    expect(rows.orders[0]).toMatchObject({ total: 5, created_at: '2001-01-01', born: '2001-01-01' });
  });

  it('names that only look like money or time', () => {
    const { defs } = schema({ calendar: { id: 'SERIAL pk', sender: 'VARCHAR', total_visits: 'INTEGER', weekend: 'BOOLEAN' } });
    expect(generate(defs, [], {}).rows.calendar.every((r) => typeof r.sender === 'string' && typeof r.weekend === 'boolean' && r.total_visits !== null)).toBe(true);
  });

  it('a unique date stays unique', () => {
    const { defs } = schema({ days: { id: 'SERIAL pk', created_at: 'DATE unique' } });
    expect(new Set(generate(defs, [], { days: 300 }).rows.days.map((r) => r.created_at)).size).toBe(300);
  });

  it('points a row of a tree at one that came before', () => {
    const s = schema({ categories: { id: 'SERIAL pk', parent_id: 'INTEGER' } }, { 'categories.parent_id': ['categories.id'] });
    const { categories } = generate(s.defs, s.relationships, {}).rows;
    expect(categories.filter((c) => c.parent_id !== null).length).toBeGreaterThan(20);
    for (const c of categories) if (c.parent_id !== null) expect(c.parent_id as number).toBeLessThan(c.id as number);
  });

  it('understands camelCase and cents in an INTEGER', () => {
    const s = schema(
      { invoices: { id: 'SERIAL pk', totalAmount: 'INTEGER', issuedAt: 'TIMESTAMP', dueDate: 'DATE' }, invoiceLines: { id: 'SERIAL pk', invoiceId: 'INTEGER required', qty: 'INTEGER', unitPrice: 'INTEGER' } },
      { 'invoiceLines.invoiceId': ['invoices.id', { minCardinality: 1, maxCardinality: 4 }] },
    );
    const { invoices, invoiceLines } = generate(s.defs, s.relationships, { invoiceLines: 120 }).rows;
    for (const i of invoices) {
      expect(i.totalAmount).toBe(invoiceLines.filter((l) => l.invoiceId === i.id).reduce((n, l) => n + Number(l.qty) * Number(l.unitPrice), 0));
      expect(time(i.dueDate)).toBeGreaterThan(time(i.issuedAt) - 86_400_000);
    }
  });
});

describe('speed', () => {
  it('makes the most rows a job can have in seconds', () => {
    const start = Date.now();
    template('shop', { customers: 10_000, products: 10_000, orders: 10_000, order_items: 10_000, payments: 10_000 });
    expect(Date.now() - start).toBeLessThan(15_000);
    // The runner's own limit is 5 seconds, too short for a busy machine
  }, 20_000);
});
