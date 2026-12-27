import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildTemplate } from '@relatrix/contracts';
import { main, type Io } from './main';

const folder = mkdtempSync(join(tmpdir(), 'relatrix-'));
const recipe = join(folder, 'relatrix.json');
const design = { name: 'shop', ...buildTemplate('shop') };
const payments = design.tables.find((t) => t.name === 'payments')!.id;
writeFileSync(recipe, JSON.stringify({
  relatrix: 1, design, seed: 1, today: '2026-06-15', facts: [{ type: 'duplicate', tableId: payments, count: 1 }],
  rows: { customers: 5, products: 5, orders: 10, order_items: 20, payments: 10 },
}));

function setup(answer: string[][] = []) {
  const ran: string[] = [];
  const lines: string[] = [];
  const connect = vi.fn(async () => ({ dialect: 'postgresql' as const, run: async (sql: string) => void ran.push(sql), query: async () => answer, close: async () => undefined }));
  const io: Io = { env: {}, out: (t) => lines.push(t), err: (t) => lines.push(t), connect };
  return { ran, connect, output: () => lines.join('\n'), run: (...args: string[]) => main(args, io), io };
}

describe('relatrix', () => {
  it('seed creates what is missing, then adds the rows', async () => {
    const { run, ran, output } = setup();
    expect(await run('seed', recipe, '--url', 'postgresql://localhost/dev')).toBe(0);
    expect(ran[0]).toContain('CREATE TABLE IF NOT EXISTS');
    expect(ran[0]).not.toContain('DROP');
    expect(ran.slice(1).join('')).toContain('INSERT INTO "customers"');
    // The rows go in pieces, all in one transaction
    expect(ran[1]).toMatch(/BEGIN;\s*$/);
    expect(ran[ran.length - 1]).toMatch(/COMMIT;\s*$/);
    expect(output()).toMatch(/11 {2}payments/);
  });

  it('takes the address from DATABASE_URL', async () => {
    const { io, connect } = setup();
    expect(await main(['seed', recipe], { ...io, env: { DATABASE_URL: 'postgresql://localhost/env' } })).toBe(0);
    expect(connect).toHaveBeenCalledWith(new URL('postgresql://localhost/env'));
  });

  it('--replace needs a yes for another computer', async () => {
    const { run, ran, connect, output } = setup();
    expect(await run('seed', recipe, '--replace', '--url', 'postgresql://db.example.com/prod')).toBe(1);
    expect(output()).toContain('--yes');
    expect(connect).not.toHaveBeenCalled();
    expect(await run('seed', recipe, '--replace', '--yes', '--url', 'postgresql://db.example.com/prod')).toBe(0);
    expect(ran[0]).toContain('DROP TABLE');
    expect(await run('seed', recipe, '--replace', '--url', 'postgresql://127.0.0.1/dev')).toBe(0);
  });

  it('check fails when an answer is wrong', async () => {
    const { run, output } = setup([['1', '2']]);
    expect(await run('check', recipe, '--url', 'postgresql://localhost/dev')).toBe(1);
    expect(output()).toContain('WRONG');
  });

  it('writes SQL and code', async () => {
    const { run, output } = setup();
    expect(await run('sql', recipe, '--dialect', 'mysql')).toBe(0);
    expect(output()).toContain('ENGINE=InnoDB');
    expect(await run('code', recipe, '--format', 'prisma', '--out', folder)).toBe(0);
    expect(readFileSync(join(folder, 'prisma/schema.prisma'), 'utf8')).toContain('model OrderItems {');
    expect(readFileSync(join(folder, 'prisma/seed.ts'), 'utf8')).toContain('prisma.orderItems.createMany');
    expect(await run('code', recipe, '--format', 'django', '--out', folder)).toBe(0);
    expect(readFileSync(join(folder, 'models.py'), 'utf8')).toContain('class OrderItems(models.Model):');
  });

  it.each([
    [['seed'], /Which recipe/], [['seed', 'missing.json'], /Can't read missing.json/], [['fly', recipe], /no command "fly"/],
    [['seed', recipe], /Which database/], [['code', recipe, '--format', 'java'], /prisma or drizzle or typeorm/],
    [['seed', recipe, '--url', 'sqlite://x/y'], /postgresql:\/\/ or mysql/], [['seed', recipe, '--what'], /--what/],
  ])('%j says what is wrong', async (args, message) => {
    const { run, output } = setup();
    expect(await run(...args)).toBe(1);
    expect(output()).toMatch(message);
  });

  it('never repeats an address, which can hold a password', async () => {
    const { run, output } = setup();
    expect(await run('seed', recipe, '--url', 'not a url secret')).toBe(1);
    expect(output()).not.toContain('secret');
  });

  it('refuses a file that is not a recipe, and says where', async () => {
    const file = join(folder, 'other.json');
    writeFileSync(file, '{"relatrix":2}');
    const { run, output } = setup();
    expect(await run('seed', file)).toBe(1);
    expect(output()).toContain('is not a recipe');
  });
});
