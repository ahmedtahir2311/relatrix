import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { strFromU8, unzipSync } from 'fflate';
import { buildTemplate } from '@relatrix/contracts';
import { FactError, type Design } from '@relatrix/engine';
import { env } from '../../config/env';
import { GenerationRunner } from './generation.runner';
import type { Work, WorkResult, WorkStep } from './generation.work';

let ids = 0;
const shop = buildTemplate('shop', () => `id${++ids}`) as Design;
const work = (rows: number, extra: Partial<Work> = {}): Work => ({
  design: shop,
  options: { rows: Object.fromEntries(shop.tables.map((t) => [t.id, rows])), seed: 1, today: new Date('2026-01-01') },
  dialect: 'postgresql',
  file: null,
  ...extra,
});

async function all(steps: AsyncGenerator<WorkStep, WorkResult>) {
  const seen: WorkStep[] = [];
  for (;;) {
    const { done, value } = await steps.next();
    if (done) return { seen, result: value };
    seen.push(value);
  }
}

// Each job starts a real thread, which is slow on a busy machine
jest.setTimeout(30_000);

describe('GenerationRunner', () => {
  const runner = new GenerationRunner();
  let folder: string;
  beforeAll(() => (folder = mkdtempSync(join(tmpdir(), 'runner-'))));
  afterAll(() => rmSync(folder, { recursive: true }));

  it('gives the tables, then the SQL', async () => {
    const { seen, result } = await all(runner.run(work(3)));
    expect(seen.map((s) => s.type)).toEqual([...shop.tables.map(() => 'table'), 'made', 'sql', ...shop.tables.map(() => 'sql'), 'sql']);
    expect(result.fileSizeBytes).toBe(0);
  });

  it.each(['SQL', 'JSON', 'CSV'] as const)('writes a %s file', async (format) => {
    const path = join(folder, format);
    const { seen, result } = await all(runner.run(work(1_500, { file: { format, path } })));
    const file = readFileSync(path);
    expect(file).toHaveLength(result.fileSizeBytes);
    const made = seen.find((s) => s.type === 'made')!.rows;
    const count = {
      SQL: () => file.toString().match(/^ {2}\(/gm)!.length,
      JSON: () => (Object.values(JSON.parse(file.toString())) as unknown[][]).flat().length,
      CSV: () => Object.values(unzipSync(file)).reduce((n, csv) => n + strFromU8(csv).split(/\n(?=\d+,)/).length - 1, 0),
    }[format]();
    expect(count).toBe(made);
  });

  it('leaves the API free to answer while it works', async () => {
    let [longest, last] = [0, Date.now()];
    const ticks = setInterval(() => {
      longest = Math.max(longest, Date.now() - last);
      last = Date.now();
    }, 5);
    await all(runner.run(work(20_000, { file: { format: 'SQL', path: join(folder, 'large') } })));
    clearInterval(ticks);
    expect(longest).toBeLessThan(500);
  }, 30_000);

  it('passes on a fact that cannot be true', async () => {
    const orders = shop.tables.find((t) => t.name === 'orders')!;
    const date = orders.columns.find((c) => c.dataType === 'TIMESTAMP')!;
    const facts = [{ type: 'growth', tableId: orders.id, columnId: date.id, percent: 100_000, months: 24 }] as unknown as Work['options']['facts'];
    await expect(all(runner.run(work(3, { options: { ...work(3).options, facts } })))).rejects.toBeInstanceOf(FactError);
  });

  it('says so when the rows do not fit in memory, and lives on', async () => {
    const limit = jest.replaceProperty(env, 'GENERATION_MEMORY_MB', 40);
    await expect(all(runner.run(work(50_000)))).rejects.toThrow(/more memory than the server has/);
    limit.restore();
    expect((await all(runner.run(work(1)))).seen).not.toHaveLength(0);
  }, 30_000);
});
