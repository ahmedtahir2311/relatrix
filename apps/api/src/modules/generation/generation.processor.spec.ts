import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import type { ExportFormat } from '@relatrix/contracts';
import type { DrizzleService } from '../../database/drizzle.service';
import type { DbDriverFactory } from '../../integrations/target-db/db-driver.factory';
import type { GenerationGateway } from './generation.gateway';
import { GenerationProcessor } from './generation.processor';
import type { GenerationJobData } from './generation.queue';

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

function setup(options: { schema?: unknown; connection?: unknown; cancelAfter?: number } = {}) {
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
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => (options.connection ? [options.connection] : []) }) }),
    }),
  };
  const gateway = { emitProgress: jest.fn(), emitCompleted: jest.fn(), emitFailed: jest.fn() };
  const driver = { executeSql: jest.fn(), disconnect: jest.fn().mockResolvedValue(undefined) };
  const factory = { createFromConnection: jest.fn().mockResolvedValue(driver) };
  const processor = new GenerationProcessor(
    { db } as unknown as DrizzleService,
    gateway as unknown as GenerationGateway,
    factory as unknown as DbDriverFactory,
  );
  const run = (exportFormat: ExportFormat, config: object = {}) =>
    processor.process({
      data: {
        jobId: 'j1', userId: 'me', schemaName: 'my shop',
        config: { schemaId: 's1', tableRowCounts: { users: 2 }, seed: 7, batchSize: 3, locale: 'en', exportFormat, ...config },
      },
    } as unknown as Job<GenerationJobData>);
  return { run, patches, gateway, driver, factory };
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
    const { run, patches } = setup();
    await run('SQL');
    const { exportInfo } = patches.at(-1)!;
    expect(exportInfo).toMatchObject({ format: 'SQL', downloadUrl: '/api/generation/jobs/j1/export' });
    expect(exportInfo.fileName).toMatch(/^my_shop_.*\.sql$/);
    expect(exportInfo.sql.indexOf('INTO "users"')).toBeLessThan(exportInfo.sql.indexOf('INTO "orders"'));
    expect(exportInfo.fileSizeBytes).toBe(Buffer.byteLength(exportInfo.sql));
  });

  it('JSON: every foreign key points at a generated row', async () => {
    const { run, patches } = setup();
    await run('JSON');
    const { json, fileName } = patches.at(-1)!.exportInfo;
    const ids = json.users.map((u: { id: string }) => u.id);
    expect(fileName).toMatch(/\.json$/);
    expect(json.orders).toHaveLength(3);
    for (const order of json.orders) expect(ids).toContain(order.user_id);
  });

  it('CSV: one file per table', async () => {
    const { run, patches } = setup();
    await run('CSV');
    const { csv, fileSizeBytes } = patches.at(-1)!.exportInfo;
    expect(Object.keys(csv).sort()).toEqual(['orders', 'users']);
    expect(fileSizeBytes).toBe(csv.users.length + csv.orders.length);
  });

  it('gives the same rows for the same seed', async () => {
    const [a, b] = [setup(), setup()];
    await a.run('CSV');
    await b.run('CSV');
    expect(a.patches.at(-1)!.exportInfo.csv).toEqual(b.patches.at(-1)!.exportInfo.csv);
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
    it('writes the rows and closes the connection', async () => {
      const { run, patches, driver, gateway } = setup({ connection: { id: 'c1', dialect: 'postgresql' } });
      await run('DIRECT_SEED', { connectionId: 'c1' });
      expect(driver.executeSql).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "users"'));
      expect(driver.disconnect).toHaveBeenCalled();
      expect(gateway.emitProgress).toHaveBeenCalledWith('j1', expect.objectContaining({ stage: 'seeding' }));
      expect(patches.at(-1)!.exportInfo.directSeed).toEqual({
        connectionId: 'c1', tablesSeeded: ['users', 'orders'], rowsInserted: 5,
      });
    });

    it('closes the connection when the insert fails, and keeps the first error', async () => {
      const { run, driver, patches } = setup({ connection: { id: 'c1' } });
      driver.executeSql.mockRejectedValue(new Error('relation "users" does not exist'));
      driver.disconnect.mockRejectedValue(new Error('already closed'));
      await expect(run('DIRECT_SEED', { connectionId: 'c1' })).rejects.toThrow(/does not exist/);
      expect(driver.disconnect).toHaveBeenCalled();
      expect(patches.at(-1)).toMatchObject({ status: 'failed' });
    });

    it.each([
      ['no connection is named', {}, 'connectionId required'],
      ['the connection is not the user\'s', { connectionId: 'c9' }, 'Connection not found'],
    ])('fails when %s', async (_case, config, message) => {
      const { run, factory } = setup();
      await expect(run('DIRECT_SEED', config)).rejects.toThrow(message);
      expect(factory.createFromConnection).not.toHaveBeenCalled();
    });

    it('SQL: writes the file for the database that was asked for', async () => {
      const { run, patches } = setup();
      await run('SQL', { dialect: 'mysql' });
      expect(patches.at(-1)!.exportInfo.sql).toContain('INSERT INTO `users`');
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
