import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildTemplate } from '@relatrix/contracts';
import { connect, type Database } from '../src/database';
import { main } from '../src/main';
import { seed } from '../src/index';

// Needs a PostgreSQL, and TEST_MYSQL_URL for MySQL. It makes databases of its
// own: the API's and the action's suites run at the same time, in theirs.
const base = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:password@localhost:5432/relatrix_test';
const mysql = process.env.TEST_MYSQL_URL;
const at = (url: string, path: string) => Object.assign(new URL(url), { pathname: path }).href;
const urls = [
  ['postgresql', at(base, '/relatrix_cli'), at(base, '/postgres')],
  ...(mysql ? [['mysql', at(mysql, '/relatrix_cli'), mysql]] : []),
];

describe.each(urls)('relatrix on %s', (_, url, server) => {
  let db: Database;
  const lines: string[] = [];
  const io = { env: { DATABASE_URL: url }, out: (t: string) => lines.push(t), err: (t: string) => lines.push(t), connect };
  const design = { name: 'shop', ...buildTemplate('shop') };
  const column = (path: string) => design.tables.find((t) => t.name === path.split('.')[0])!.columns.find((c) => c.name === path.split('.')[1])!.id;
  const table = (name: string) => design.tables.find((t) => t.name === name)!.id;
  const file = join(mkdtempSync(join(tmpdir(), 'relatrix-')), 'relatrix.json');
  writeFileSync(file, JSON.stringify({
    relatrix: 1, design, seed: 3, today: '2026-06-15',
    rows: { customers: 40, products: 20, orders: 150, order_items: 300, payments: 160 },
    facts: [
      { type: 'growth', tableId: table('orders'), amountColumnId: column('orders.total'), percent: 8, months: 6 },
      { type: 'top', linkColumnId: column('order_items.product_id'), percent: 20 },
    ],
  }));

  beforeAll(async () => {
    const admin = await connect(new URL(server));
    // One at a time: PostgreSQL makes no database inside a script of several statements
    await admin.run('DROP DATABASE IF EXISTS relatrix_cli');
    await admin.run('CREATE DATABASE relatrix_cli');
    await admin.close();
    db = await connect(new URL(url));
  });
  afterAll(() => db?.close());

  it('fills a database twice with the same rows, and its answers are right', async () => {
    const code = await main(['seed', file, '--replace'], io);
    expect([code, ...lines]).toEqual([0, ...lines]);
    const rows = () => db.query('SELECT id, total, placed_at FROM orders ORDER BY id');
    const first = await rows();
    expect(first).toHaveLength(150);
    expect(await main(['check', file], io)).toBe(0);
    expect(await main(['seed', file], io)).toBe(1);
    expect(lines.at(-1)).toContain('the replace option starts over');
    expect(await main(['seed', file, '--replace'], io)).toBe(0);
    expect(await rows()).toEqual(first);
    await db.run('UPDATE orders SET total = total + 1 WHERE id = 1');
    expect(await main(['check', file], io)).toBe(1);
  });

  it('seed() fills it from a test, and gives back what is in there', async () => {
    const rows = await seed(file, { url, replace: true });
    expect(rows.orders).toHaveLength(150);
    const [[count, email]] = await db.query('SELECT COUNT(*), MIN(email) FROM customers');
    expect(count).toBe('40');
    expect(rows.customers.map((c) => c.email)).toContain(email);
    await expect(seed(file, { url })).rejects.toThrow(/No rows were added/);
  });
});
