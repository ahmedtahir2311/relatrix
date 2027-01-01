import { SCHEMA_TEMPLATES, buildTemplate, type SchemaTemplate } from '@relatrix/contracts';
import type { ColumnDef, Design, RelationshipDef, TableDef } from '../types';
import { generate } from './run';

type Row = Record<string, unknown>;

function run(design: Design, options: { rows?: number; seed?: number; facts?: Parameters<typeof generate>[1]['facts']; realistic?: boolean } = {}) {
  const { rows = 80, seed = 3, facts, realistic } = options;
  const made = generate(design, { rows: Object.fromEntries(design.tables.map((t) => [t.id, rows])), seed, facts, realistic, today: new Date('2026-06-15') });
  return Object.fromEntries(design.tables.map((t) => [t.name, made.data.get(t.id)!])) as Record<string, Row[]>;
}

/** Tables as `{ orders: { customer_id: '->customers' } }`. Every one has an id. */
function design(tables: Record<string, Record<string, string>>): Design {
  const relationships: RelationshipDef[] = [];
  const defs = Object.entries(tables).map(([name, columns]): TableDef => ({
    id: name, name, displayName: name,
    columns: Object.entries({ id: 'SERIAL', ...columns }).map(([column, text], position): ColumnDef => {
      const [type, provider] = text.split(' ');
      const parent = type.startsWith('->') ? type.slice(2).replace('?', '') : undefined;
      if (parent) relationships.push({ sourceTableId: name, sourceColumnId: `${name}.${column}`, targetTableId: parent, targetColumnId: `${parent}.id` });
      return {
        id: `${name}.${column}`, name: column, dataType: (parent ? 'INTEGER' : type) as ColumnDef['dataType'], position, defaultValue: null, fakerProvider: provider ?? null,
        isPrimaryKey: column === 'id', isUnique: false, isForeignKey: !!parent, isNullable: type.endsWith('?'),
      };
    }),
  }));
  return { tables: defs, relationships };
}
const byId = (rows: Row[]) => new Map(rows.map((r) => [r.id, r]));

const shop = (orderCustomer = '->customers via:address_id') => design({
  customers: { spent: 'DECIMAL sum:orders.total', orders: 'INTEGER count:orders', usual: 'DECIMAL avg:orders.total' },
  addresses: { customer_id: '->customers' },
  orders: { customer_id: orderCustomer, address_id: '->addresses', total: 'DECIMAL', gift_address_id: '->addresses? within:customer_id' },
  items: { order_id: '->orders', size: 'VARCHAR list:S,M,L', price: 'INTEGER match:size:S=5,*=9' },
  returns: { order_id: '->orders' },
  return_items: { return_id: '->returns', item_id: '->items? within:return_id' },
});

describe('column rules', () => {
  const rows = run(shop());

  it('via: takes the parent of another parent', () => {
    const addresses = byId(rows.addresses);
    for (const o of rows.orders) expect(o.customer_id).toBe(addresses.get(o.address_id)!.customer_id);
  });

  it('within: stays with the same customer, and follows a column that has a rule of its own', () => {
    const addresses = byId(rows.addresses);
    for (const o of rows.orders) expect(addresses.get(o.gift_address_id)!.customer_id).toBe(o.customer_id);
  });

  it('within: goes by what both have in common, and is empty when nothing fits', () => {
    const [items, returns] = [byId(rows.items), byId(rows.returns)];
    const filled = rows.return_items.filter((r) => r.item_id !== null);
    expect(filled.length).toBeGreaterThan(0);
    for (const r of filled) expect(items.get(r.item_id)!.order_id).toBe(returns.get(r.return_id)!.order_id);
    for (const r of rows.return_items.filter((x) => x.item_id === null)) {
      expect(rows.items.some((i) => i.order_id === returns.get(r.return_id)!.order_id)).toBe(false);
    }
  });

  it('match: goes by another column, with * for the rest', () => {
    for (const i of rows.items) expect(i.price).toBe(i.size === 'S' ? 5 : 9);
  });

  it('sum, count and avg: add up the rows that point here', () => {
    for (const c of rows.customers) {
      const totals = rows.orders.filter((o) => o.customer_id === c.id).map((o) => Number(o.total));
      const sum = totals.reduce((a, b) => a + b, 0);
      expect(c.orders).toBe(totals.length);
      expect(c.spent).toBeCloseTo(sum, 2);
      expect(Math.abs(Number(c.usual) - sum / Math.max(totals.length, 1))).toBeLessThan(0.0051);
    }
  });

  it('leaves a link alone that a fact is about', () => {
    const made = run(shop(), { facts: [{ type: 'top', linkColumnId: 'orders.customer_id', percent: 50 }] });
    const counts = new Map<unknown, number>();
    for (const o of made.orders) counts.set(o.customer_id, (counts.get(o.customer_id) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBe(40);
  });

  it('copes with a rule about a column that is not there, and with columns that go by each other', () => {
    expect(run(shop('->customers via:nothing')).orders).toHaveLength(80);
    expect(run(design({ a: {}, b: { a_id: '->a' }, c: { b_id: '->b within:a_id', a_id: '->a via:b_id' } })).c).toHaveLength(80);
  });

  it('needs realistic rows', () => {
    expect(run(shop(), { realistic: false }).orders).toHaveLength(80);
  });
});

describe.each(Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[])('the rules of the %s template', (name) => {
  const made = buildTemplate(name) as Design;
  const linkOf = (t: TableDef, c: ColumnDef | undefined) => made.relationships.find((r) => r.sourceTableId === t.id && r.sourceColumnId === c?.id);
  const tableOf = (id: string) => made.tables.find((t) => t.id === id)!;

  it('name columns and tables that are there', () => {
    for (const t of made.tables) {
      for (const c of t.columns) {
        const [, rule, rest] = /^(via|within|match|sum|avg|count):(.+)$/.exec(c.fakerProvider ?? '') ?? [];
        const where = `${t.name}.${c.name}`;
        if (rule === 'via' || rule === 'within') {
          const other = linkOf(t, t.columns.find((x) => x.name === rest));
          const own = linkOf(t, c);
          expect([where, !!other, !!own]).toEqual([where, true, true]);
          const parents = (id: string) => made.relationships.filter((r) => r.sourceTableId === id && r.targetTableId !== id).map((r) => r.targetTableId);
          const fits = rule === 'via'
            ? parents(other!.targetTableId).includes(own!.targetTableId)
            : [other!.targetTableId, ...parents(other!.targetTableId)].some((id) => parents(own!.targetTableId).includes(id));
          expect([where, fits]).toEqual([where, true]);
        } else if (rule === 'match') {
          expect([where, t.columns.some((x) => x.name === rest.split(':')[0])]).toEqual([where, true]);
        } else if (rule) {
          const [child, field] = rest.split('.');
          const link = made.relationships.find((r) => r.targetTableId === t.id && tableOf(r.sourceTableId).name === child);
          expect([where, !!link]).toEqual([where, true]);
          if (field) expect([where, tableOf(link!.sourceTableId).columns.some((x) => x.name === field)]).toEqual([where, true]);
        }
      }
    }
  });
});
