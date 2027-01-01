import { buildSample } from '@relatrix/contracts';
import { Client } from 'pg';
import { startApp } from './support/app';
import { resetTarget, targetConnection } from './support/target-db';

jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  resolvePublicAddress: async () => '127.0.0.1',
}));

// In a file of its own: with a second server on the same queue, that one would do the work
describe('a server that stops', () => {
  it('ends its live runs, and says why', async () => {
    await resetTarget();
    const server = await startApp();
    const owner = await server.newUser();
    const id = (await owner.post('/connections', targetConnection()).expect(201)).body.data.id;
    const schema = (await owner.post('/schemas', { name: 'shop', design: buildSample('shop') }).expect(201)).body.data;
    await owner.post('/migration/jobs', { schemaId: schema.id, connectionId: id, format: 'DIRECT_APPLY' }).expect(201);
    const run = (await owner.post('/lab/runs', { kind: 'live', schemaId: schema.id, connectionId: id, rowsPerMinute: 600 }).expect(201)).body.data.id;
    const state = async () => (await queryApp(`SELECT status, error, report FROM lab_runs WHERE id = '${run}'`))[0];
    for (let i = 0; i < 50 && ((await state()).report?.inserted ?? 0) === 0; i++) await new Promise((resolve) => setTimeout(resolve, 100));
    await server.app.close();
    expect(await state()).toMatchObject({ status: 'failed', error: expect.stringContaining('server stopped'), report: { inserted: expect.any(Number) } });
  });
});

async function queryApp(sql: string): Promise<Array<{ status: string; error: string; report: { inserted: number } | null }>> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const { rows } = await client.query(sql);
  await client.end();
  return rows;
}
