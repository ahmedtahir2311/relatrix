import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import type { ExportFormat } from '@relatrix/contracts';
import { NotFoundException } from '@nestjs/common';
import type { DrizzleService } from '../../database/drizzle.service';
import type { ConnectionsService } from '../connections';
import type { GenerationGateway } from './generation.gateway';
import { FileStore } from '../../integrations/files/file-store';
import { GenerationProcessor } from './generation.processor';
import type { GenerationJobData } from './generation.queue';
import type { GenerationRunner } from './generation.runner';
import { work, type Work } from './generation.work';
import { existsSync, readFileSync } from 'fs';
import { strFromU8, unzipSync } from 'fflate';

const col = (id: string, name: string, extra: object = {}) => ({
  id, name, dataType: 'UUID', isPrimaryKey: name === 'id', isNullable: false, isUnique: false,
  isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0, ...extra,
});
const schema = {
  id: 's1',
  // Child first, so the order below proves the sort
  tables: [
    { id: 'orders', name: 'orders', displayName: 'Orders', columns: [col('o1', 'id'), col('o2', 'user_id', { position: 1 })] },
    { id: 'users', name: 'users', displayName: 'Users', columns: [col('u1', 'id')] },
  ],
  relationships: [{ sourceTableId: 'orders', sourceColumnId: 'o2', targetTableId: 'users', targetColumnId: 'u1' }],
};

function setup(options: { schema?: unknown; connection?: unknown; cancelAfter?: number; filled?: number } = {}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each patch sets different columns
  const patches: Array<Record<string, any>> = [];
  const db = {
    query: { schemas: { findFirst: jest.fn().mockResolvedValue('schema' in options ? options.schema : schema) } },
    update: () => ({ set: (patch: object) => ({ where: () => ({ returning: async () => {
      // A cancelled job matches no row
      if (patches.length >= (options.cancelAfter ?? Infinity)) return [];
      patches.push(patch);
      return [{ id: 'j1' }];
    } }) }) }),
  };
  const gateway = { emitProgress: jest.fn(), emitCompleted: jest.fn(), emitFailed: jest.fn() };
  const driver = { executeSql: jest.fn().mockResolvedValue(undefined), executeQuery: jest.fn().mockResolvedValue({ rows: [{ filled: options.filled ?? 0 }] }) };
  const connections = {
    find: jest.fn(async () => {
      if (!options.connection) throw new NotFoundException('Connection not found');
      return { row: options.connection };
    }),
    use: jest.fn((_connection: unknown, work: (d: typeof driver) => Promise<unknown>) => work(driver)),
  };
  // The same work, without the thread around it: see generation.runner.spec.ts
  const ended = jest.fn();
  const runner = {
    async *run(input: Work) {
      try {
        return yield* work(input);
      } finally {
        ended();
      }
    },
  };
  const stored = new Map<string, Buffer>();
  const paths: string[] = [];
  const files = {
    put: jest.fn(async (key: string, path: string) => {
      paths.push(path);
      stored.set(key, readFileSync(path));
    }),
    delete: jest.fn(async (key: string) => void stored.delete(key)),
  };
  const processor = new GenerationProcessor(
    { db } as unknown as DrizzleService,
    gateway as unknown as GenerationGateway,
    connections as unknown as ConnectionsService,
    runner as unknown as GenerationRunner,
    files as unknown as FileStore,
  );
  const run = (exportFormat: ExportFormat, config: object = {}) =>
    processor.process({
      data: {
        jobId: 'j1', userId: 'me', schemaName: 'my shop',
        config: { schemaId: 's1', tableRowCounts: { users: 2 }, seed: 7, batchSize: 3, locale: 'en', exportFormat, ...config },
      },
    } as unknown as Job<GenerationJobData>);
  const file = () => stored.get('exports/j1')!;
  return { run, patches, gateway, driver, connections, files, stored, paths, file, ended };
}

describe('GenerationProcessor', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('runs a job from running to completed', async () => {
    const { run, patches, gateway } = setup();
    await run('SQL');
    expect(patches[0]).toMatchObject({ status: 'running', startedAt: expect.any(Date) });
    // users: 2 as asked, orders: batchSize
    expect(patches.at(-1)).toMatchObject({ status: 'completed', rowsGenerated: 5, completedAt: expect.any(Date) });
    expect(gateway.emitCompleted).toHaveBeenCalledWith('j1', { rowsGenerated: 5 });
  });

  it('reports progress parents first, never going back', async () => {
    const { run, gateway } = setup();
    await run('SQL');
    const events = gateway.emitProgress.mock.calls.map(([, p]) => p);
    expect(events.map((e) => e.tableName ?? e.stage)).toEqual(['Users', 'Orders', 'formatting']);
    expect(events.map((e) => e.percentComplete)).toEqual([36, 90, 95]);
  });

  it('SQL: inserts parents before children', async () => {
    const { run, patches, file } = setup();
    await run('SQL');
    const { exportInfo } = patches.at(-1)!;
    const sql = file().toString();
    expect(exportInfo).not.toHaveProperty('sql');
    expect(exportInfo).toMatchObject({ format: 'SQL', downloadUrl: '/api/generation/jobs/j1/export' });
    expect(exportInfo.fileName).toMatch(/^my_shop_.*\.sql$/);
    expect(sql.indexOf('INTO "users"')).toBeGreaterThan(0);
    expect(sql.indexOf('INTO "users"')).toBeLessThan(sql.indexOf('INTO "orders"'));
    expect(exportInfo.fileSizeBytes).toBe(file().length);
  });

  it('JSON: every foreign key points at a generated row', async () => {
    const { run, patches, file } = setup();
    await run('JSON');
    const { fileName } = patches.at(-1)!.exportInfo;
    const json = JSON.parse(file().toString());
    const ids = json.users.map((u: { id: string }) => u.id);
    expect(fileName).toMatch(/\.json$/);
    expect(json.orders).toHaveLength(3);
    for (const order of json.orders) expect(ids).toContain(order.user_id);
  });

  it('CSV: one file per table', async () => {
    const { run, patches, file } = setup();
    await run('CSV');
    const { fileName, fileSizeBytes } = patches.at(-1)!.exportInfo;
    const csv = unzipSync(file());
    expect(Object.keys(csv).sort()).toEqual(['orders.csv', 'users.csv']);
    expect(strFromU8(csv['orders.csv']).split('\n')).toHaveLength(4);
    expect(fileName).toMatch(/\.zip$/);
    expect(fileSizeBytes).toBe(file().length);
  });

  it('gives the same rows for the same seed', async () => {
    const [a, b] = [setup(), setup()];
    await a.run('CSV');
    await b.run('CSV');
    expect(a.file()).toEqual(b.file());
  });

  it('leaves nothing behind: no temporary file, no thread, no file of a job deleted meanwhile', async () => {
    const done = setup();
    await done.run('SQL');
    expect(done.stored.size).toBe(1);
    // running, users, orders: only the last update finds it gone
    const gone = setup({ cancelAfter: 3 });
    await gone.run('SQL');
    expect(gone.files.put).toHaveBeenCalled();
    expect(gone.stored.size).toBe(0);
    const broken = setup();
    broken.files.put.mockRejectedValue(new Error('The bucket is away'));
    await expect(broken.run('SQL')).rejects.toThrow('The bucket is away');
    expect(broken.patches.at(-1)).toMatchObject({ status: 'failed' });
    for (const { paths, ended } of [done, gone, broken]) {
      expect(ended).toHaveBeenCalledTimes(1);
      expect(paths.filter(existsSync)).toEqual([]);
    }
  });

  it.each([0, 1, 2])('stops quietly when cancelled after %i updates, before writing to the database', async (cancelAfter) => {
    const { run, patches, driver, gateway } = setup({ cancelAfter, connection: { id: 'c1', dialect: 'postgresql' } });
    await run('DIRECT_SEED', { connectionId: 'c1' });
    expect(patches).toHaveLength(cancelAfter);
    expect(driver.executeSql).not.toHaveBeenCalled();
    expect(gateway.emitCompleted).not.toHaveBeenCalled();
    expect(gateway.emitFailed).not.toHaveBeenCalled();
  });

  describe('DIRECT_SEED', () => {
    it('writes the rows', async () => {
      const { run, patches, driver, gateway } = setup({ connection: { id: 'c1', dialect: 'postgresql' } });
      await run('DIRECT_SEED', { connectionId: 'c1' });
      expect(driver.executeSql).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "users"'));
      expect(gateway.emitProgress).toHaveBeenCalledWith('j1', expect.objectContaining({ stage: 'seeding' }));
      expect(patches.at(-1)!.exportInfo.directSeed).toEqual({
        connectionId: 'c1', tablesSeeded: ['users', 'orders'], rowsInserted: 5,
      });
    });

    it('fails before making any rows when a table is missing', async () => {
      const { run, driver, patches } = setup({ connection: { id: 'c1', dialect: 'postgresql' } });
      driver.executeQuery.mockRejectedValue(new Error('relation "users" does not exist'));
      await expect(run('DIRECT_SEED', { connectionId: 'c1' })).rejects.toThrow(/does not exist.*Create the tables first/);
      expect(driver.executeSql).not.toHaveBeenCalled();
      expect(patches.at(-1)).toMatchObject({ status: 'failed' });
    });

    it('sends many rows in pieces, in one transaction', async () => {
      const { run, driver } = setup({ connection: { id: 'c1', dialect: 'postgresql' } });
      await run('DIRECT_SEED', { connectionId: 'c1', tableRowCounts: { users: 2, orders: 2_500 } });
      const pieces = driver.executeSql.mock.calls.flat() as string[];
      expect(pieces[0]).toContain('BEGIN;');
      expect(pieces.at(-1)).toMatch(/COMMIT;$/);
      expect(pieces.filter((p) => p.includes('INSERT INTO "orders"')).map((p) => p.match(/^ {2}\(/gm)!.length)).toEqual([1000, 1000, 500]);
    });

    it('stops at the piece that fails', async () => {
      const { run, driver } = setup({ connection: { id: 'c1', dialect: 'postgresql' } });
      driver.executeSql.mockResolvedValueOnce(undefined).mockRejectedValue(new Error('disk full'));
      await expect(run('DIRECT_SEED', { connectionId: 'c1' })).rejects.toThrow('disk full');
      expect(driver.executeSql).toHaveBeenCalledTimes(2);
    });

    it('explains a clash with a row that is there', async () => {
      const { run, driver } = setup({ connection: { id: 'c1', dialect: 'postgresql' } });
      driver.executeSql.mockRejectedValue(new Error('duplicate key value violates unique constraint "x"'));
      await expect(run('DIRECT_SEED', { connectionId: 'c1' })).rejects.toThrow(/clashes with one the database already has, so nothing was added/);
    });

    it('makes other rows than the last job with this seed when there are some already', async () => {
      const seeded = async (filled: number) => {
        const { run, driver } = setup({ connection: { id: 'c1', dialect: 'postgresql' }, filled });
        await run('DIRECT_SEED', { connectionId: 'c1' });
        return /VALUES\n {2}\('([^']+)'/.exec(driver.executeSql.mock.calls.flat().join(''))![1];
      };
      const [empty, again, beside] = [await seeded(0), await seeded(0), await seeded(1)];
      expect(again).toBe(empty);
      expect(beside).not.toBe(empty);
      expect(beside).toHaveLength(36);
    });

    it.each([
      ['no connection is named', {}, 'connectionId required'],
      ['the connection is not the user\'s', { connectionId: 'c9' }, 'Connection not found'],
    ])('fails when %s', async (_case, config, message) => {
      const { run, driver } = setup();
      await expect(run('DIRECT_SEED', config)).rejects.toThrow(message);
      expect(driver.executeSql).not.toHaveBeenCalled();
    });

    it('SQL: writes the file for the database that was asked for', async () => {
      const { run, file } = setup();
      await run('SQL', { dialect: 'mysql' });
      expect(file().toString()).toContain('INSERT INTO `users`');
    });

    // MySQL reads "users" as a string, not a table name, unless ANSI_QUOTES is on
    it('quotes names the way MySQL does for a MySQL connection', async () => {
      const { run, driver } = setup({ connection: { id: 'c1', dialect: 'mysql' } });
      await run('DIRECT_SEED', { connectionId: 'c1' });
      expect(driver.executeSql).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO `users`'));
    });
  });

  it.each([
    ['the schema was deleted', { schema: undefined }, 'SQL', 'Schema s1 not found'],
    ['the format is unknown', {}, 'XML', 'Unknown export format: XML'],
  ])('marks the job failed when %s', async (_case, options, format, message) => {
    const { run, patches, gateway } = setup(options);
    await expect(run(format as ExportFormat)).rejects.toThrow(message);
    expect(patches.at(-1)).toMatchObject({ status: 'failed', errorInfo: { code: 'GENERATION_ERROR', message } });
    expect(gateway.emitFailed).toHaveBeenCalledWith('j1', message);
    expect(gateway.emitCompleted).not.toHaveBeenCalled();
  });
});
