import { buildTemplate, type Recipe } from '@relatrix/contracts';
import { recipeSchema } from '@relatrix/contracts';
import { runRecipe, recipeRows } from '../recipe';

function recipe(extra: Partial<Recipe> = {}): Recipe {
  let n = 0;
  const id = (): string => `3f1c2a4e-8b7d-4c3a-9e1f-${String(n++).padStart(12, '0')}`;
  const design = { name: 'shop', ...buildTemplate('shop', id) };
  return recipeSchema.parse({ relatrix: 1, design, rows: { customers: 50, products: 40, orders: 100, order_items: 200, payments: 100 }, seed: 5, today: '2026-06-15', ...extra });
}

describe('difficult data', () => {
  const { data, tables, report } = runRecipe(recipe({ difficult: 20 }));
  const { difficult, difficultTotal, refusals } = report('postgresql');

  it('says where each row is, and what it tests', () => {
    expect(difficult).toHaveLength(difficultTotal);
    for (const d of difficult) {
      const table = tables.find((t) => t.name === d.table)!;
      const row = data.get(table.id)!.find((r) => String(r.id) === d.key.id)!;
      expect(row).toHaveProperty(d.column);
      expect(d.test).not.toBe('');
    }
    const perTable = (name: string) => difficult.filter((d) => d.table === name).length;
    expect(perTable('orders')).toBe(20);
    expect(perTable('order_items')).toBe(40);
  });

  it('keeps keys, links and lists of values whole', () => {
    expect(difficult.map((d) => d.column)).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(id|order_id|status|method)$/)]));
    const emails = data.get(tables.find((t) => t.name === 'customers')!.id)!.map((r) => r.email);
    expect(new Set(emails).size).toBe(emails.length);
  });

  it('tries every rule of a table, one at a time', () => {
    const orders = refusals.filter((r) => r.table === 'orders').map((r) => r.test);
    expect(orders).toEqual(expect.arrayContaining(['A second row with the same id', 'No value for customer_id, which is required', 'A customer_id that is not in customers']));
    expect(orders.some((t) => /February 29/.test(t))).toBe(true);
    expect(refusals.find((r) => r.test === 'The same email twice')).toBeDefined();
  });

  it('has nothing to say when it is off', () => {
    expect(runRecipe(recipe()).report('mysql')).toEqual({ answers: [], difficult: [], difficultTotal: 0, refusals: [] });
  });
});

describe('recipes', () => {
  it('give the same rows every time, whatever the day', () => {
    const sql = () => [...recipeRows(runRecipe(recipe()), 'postgresql')].join('').replace(/^-- Generated.*$/m, '');
    const first = sql();
    vi.useFakeTimers({ now: new Date('2031-01-01T10:00:00Z') });
    expect(sql()).toBe(first);
    vi.useRealTimers();
  });
});
