import { buildTemplate } from '@relatrix/contracts';
import type { Design } from '../types';
import { generate } from './run';

let n = 0;
const design = buildTemplate('shop', () => `id${n++}`) as unknown as Design;
const rows = Object.fromEntries(design.tables.map((t) => [t.id, 20]));

describe('rows for a database that has some', () => {
  const make = (beside?: Parameters<typeof generate>[1]['beside']) => generate(design, { rows, seed: 3, today: new Date('2026-06-01'), beside });

  it('repeat no key or unique value, and still point at each other', () => {
    const first = make();
    const offsets = Object.fromEntries(design.tables.flatMap((t) => t.columns.filter((c) => c.isPrimaryKey).map((c) => [c.id, 20])));
    const second = make({ offsets, tag: 'a1b2c3' });
    for (const t of design.tables) {
      const [a, b] = [first.data.get(t.id)!, second.data.get(t.id)!];
      expect(b).toHaveLength(a.length);
      for (const c of t.columns.filter((x) => x.isPrimaryKey || x.isUnique)) {
        const values = [...a, ...b].map((r) => r[c.name]).filter((v) => v !== null);
        expect(new Set(values).size).toBe(values.length);
      }
      for (const link of design.relationships.filter((r) => r.sourceTableId === t.id)) {
        const parent = design.tables.find((x) => x.id === link.targetTableId)!;
        const [from, to] = [t.columns.find((c) => c.id === link.sourceColumnId)!, parent.columns.find((c) => c.id === link.targetColumnId)!];
        const keys = new Set(second.data.get(parent.id)!.map((r) => r[to.name]));
        for (const r of b) if (r[from.name] !== null) expect(keys).toContain(r[from.name]);
      }
    }
  });

  it('get IDs that are still UUIDs, and numbers past the highest in a unique column', () => {
    const column = (id: string, dataType: string, extra: object = {}) => ({ id, name: id, dataType, isPrimaryKey: false, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0, ...extra });
    const small = { tables: [{ id: 't', name: 't', displayName: 'T', columns: [column('id', 'UUID', { isPrimaryKey: true }), column('badge', 'INTEGER')] }], relationships: [] } as unknown as Design;
    const make = (tag: string) => generate(small, { rows: { t: 5 }, seed: 1, beside: { offsets: { badge: 1_000_000 }, tag } }).data.get('t')!;
    const [a, b] = [make('aaaaaa'), make('bbbbbb')];
    for (const r of [...a, ...b]) {
      expect(r.id).toMatch(/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/);
      expect(r.badge).toBeGreaterThan(1_000_000);
    }
    expect(new Set([...a, ...b].map((r) => r.id)).size).toBe(10);
  });
});
