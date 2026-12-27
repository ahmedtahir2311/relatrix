import { run } from './run';

const url = 'postgresql://user:p%40ss@localhost/test';

async function act(env: Record<string, string>, codes = [0, 0]) {
  const lines: string[] = [];
  const ran: string[][] = [];
  const code = await run(env, (l) => lines.push(l), async (args) => { ran.push(args); return codes.shift()!; });
  return { code, lines, ran };
}

describe('the action', () => {
  it('fills the database that url names', async () => {
    const { code, ran } = await act({ INPUT_RECIPE: 'shop.json', INPUT_URL: url, INPUT_REPLACE: 'false' });
    expect(code).toBe(0);
    expect(ran).toEqual([['seed', 'shop.json', '--url', url]]);
  });

  it('takes DATABASE_URL when url is empty', async () => {
    const { ran } = await act({ INPUT_RECIPE: 'shop.json', INPUT_URL: '', DATABASE_URL: url });
    expect(ran[0]).toContain(url);
  });

  it('replaces and checks when asked to', async () => {
    const { ran } = await act({ INPUT_RECIPE: 'shop.json', INPUT_URL: url, INPUT_REPLACE: 'true', 'INPUT_ALLOW-REMOTE': 'TRUE', INPUT_CHECK: 'true' });
    expect(ran).toEqual([['seed', 'shop.json', '--url', url, '--replace', '--yes'], ['check', 'shop.json', '--url', url]]);
  });

  it('hides the address and its password before anything else is logged', async () => {
    const { lines } = await act({ INPUT_RECIPE: '', INPUT_URL: url });
    expect(lines.slice(0, 2)).toEqual(['::add-mask::postgresql://user:p%2540ss@localhost/test', '::add-mask::p@ss']);
  });

  it.each([
    [{ INPUT_URL: url }, /path of your recipe/], [{ INPUT_RECIPE: 'a.json' }, /DATABASE_URL/],
    [{ INPUT_RECIPE: 'a.json', INPUT_URL: url, INPUT_REPLACE: 'yes' }, /replace has to be true or false/],
  ])('%j fails with a reason', async (env, message) => {
    const { code, lines, ran } = await act(env as Record<string, string>);
    expect([code, ran]).toEqual([1, []]);
    expect(lines.at(-1)).toMatch(/^::error title=Relatrix seed::/);
    expect(lines.at(-1)).toMatch(message);
  });

  it('fails when filling or checking fails', async () => {
    expect((await act({ INPUT_RECIPE: 'a', INPUT_URL: url }, [1])).code).toBe(1);
    expect((await act({ INPUT_RECIPE: 'a', INPUT_URL: url, INPUT_CHECK: 'true' }, [0, 1])).code).toBe(1);
  });
});
