import { buildTemplate, MANY_CHILDREN, recipeSchema, type Recipe } from '@relatrix/contracts';
import { recipeRows, runRecipe } from '../recipe';
import { csvPieces, jsonPieces } from './engine';
import { limitsOf } from './parents';

function shop(rows: Recipe['rows']): Recipe {
  let n = 0;
  const id = (): string => `3f1c2a4e-8b7d-4c3a-9e1f-${String(n++).padStart(12, '0')}`;
  return recipeSchema.parse({ relatrix: 1, design: { name: 'shop', ...buildTemplate('shop', id) }, rows, seed: 5, today: '2026-06-15' });
}

const countRows = (sql: string): number => sql.split('\n').filter((l) => l.startsWith('  (')).length;

describe('large files, in pieces', () => {
  const generated = runRecipe(shop({ customers: 2_500, products: 10, orders: 2_000 }));
  const { tables, data } = generated;
  const customers = tables.find((t) => t.name === 'customers')!;

  it.each(['postgresql', 'mysql'] as const)('sends %s at most 1,000 rows at once, in one transaction', (dialect) => {
    const pieces = [...recipeRows(generated, dialect)];
    expect(Math.max(...pieces.map(countRows))).toBe(1_000);
    expect(countRows(pieces.join(''))).toBe(4_510);
    expect(pieces[0]).toMatch(/BEGIN;\s*$/);
    expect(pieces[pieces.length - 1]).toMatch(/COMMIT;\s*$/);
    // Each piece runs by itself, so none may stop in the middle of a statement
    for (const piece of pieces) expect(piece.trimEnd()).toMatch(/;$/);
    const names = pieces.join('').match(/INSERT INTO .customers./g);
    expect(names).toHaveLength(3);
  });

  it('writes JSON that reads back the same, also for tables without rows', () => {
    const pieces = [...jsonPieces(tables, data)];
    expect(pieces.length).toBeGreaterThan(tables.length);
    const read = JSON.parse(pieces.join('')) as Record<string, unknown[]>;
    expect(Object.keys(read)).toEqual(tables.map((t) => t.name));
    expect(read.customers).toEqual(JSON.parse(JSON.stringify(data.get(customers.id))));
    expect(read.payments).toEqual([]);
    expect([...jsonPieces([], new Map())].join('')).toBe('{}');
  });

  it('writes one header and one line for each row in CSV', () => {
    const pieces = [...csvPieces(customers, [{ id: 1 }, { id: 2 }])];
    expect(pieces.join('').split('\n')).toHaveLength(3);
    expect([...csvPieces(customers, data.get(customers.id)!)]).toHaveLength(4);
    expect([...csvPieces(customers, [])].join('')).toBe(customers.columns.map((c) => c.name).join(','));
  });
});

describe('the highest number of children', () => {
  const { tables, relationships } = shop({}).design as unknown as { tables: never[]; relationships: never[] };
  const link = relationships.find((r: { relationshipType: string }) => r.relationshipType !== 'ONE_TO_ONE')! as { sourceTableId: string };
  const child = tables.find((t: { id: string }) => t.id === link.sourceTableId)!;
  const max = (maxCardinality: number): number => limitsOf({ ...link, maxCardinality } as never, child, true).max;

  it('means any number, so that large tables still fit', () => {
    expect(max(MANY_CHILDREN)).toBe(Infinity);
    expect(max(MANY_CHILDREN - 1)).toBe(MANY_CHILDREN - 1);
    expect(max(3)).toBe(3);
  });
});
