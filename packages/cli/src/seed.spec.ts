import { buildTemplate, type RecipeInput } from '@relatrix/contracts';
import * as database from './database';
import { seed } from './index';

const recipe: RecipeInput = { relatrix: 1, design: { name: 'shop', ...buildTemplate('shop') }, seed: 1, today: '2026-06-15', rows: { customers: 5 } };

describe('seed()', () => {
  const ran: string[] = [];
  const connect = vi.spyOn(database, 'connect').mockImplementation(async () => ({ dialect: 'postgresql', run: async (sql) => void ran.push(sql), query: async () => [], close: async () => undefined }));
  beforeEach(() => { ran.length = 0; connect.mockClear(); });

  it('gives back the rows it added, the same on every run', async () => {
    const first = await seed(recipe, { url: 'postgresql://localhost/test' });
    expect(first.customers).toHaveLength(5);
    expect(ran[0]).not.toContain('DROP');
    expect(ran.slice(1).join('')).toContain(String(first.customers[0].email));
    expect(await seed(recipe, { url: 'postgresql://localhost/test' })).toEqual(first);
  });

  it('deletes tables on another computer only when that is allowed', async () => {
    const url = 'postgresql://user:secret@db.example.com/prod';
    await expect(seed(recipe, { url, replace: true })).rejects.toThrow(/db\.example\.com.*allowRemote/);
    expect(connect).not.toHaveBeenCalled();
    await seed(recipe, { url, replace: true, allowRemote: true });
    expect(ran[0]).toContain('DROP TABLE');
  });

  it('says what is wrong with the recipe or the address', async () => {
    await expect(seed('missing.json', { url: 'postgresql://localhost/x' })).rejects.toThrow(/Can't read missing.json/);
    await expect(seed({ relatrix: 2 } as never, { url: 'postgresql://localhost/x' })).rejects.toThrow(/not a recipe/);
    const wrong = seed(recipe, { url: 'secret' });
    await expect(wrong).rejects.toThrow(/not valid/);
    await expect(wrong).rejects.not.toThrow(/secret/);
  });
});
