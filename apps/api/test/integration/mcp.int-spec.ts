import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { AccessLogEntry, CreateAccessKeyRequest, CreatedAccessKey, Proposal } from '@relatrix/contracts';
import { DrizzleService } from '../../src/database/drizzle.service';
import { accessKeys } from '../../src/database/schema';
import { MISSING_ID, PASSWORD, startApp, type TestApp, type TestUser } from './support/app';
import { createShop } from './support/shop-schema';
import { queryTarget, resetTarget, targetConnection } from './support/target-db';

jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  resolvePublicAddress: async () => '127.0.0.1',
}));

const REVIEWS = 'CREATE TABLE reviews (id SERIAL PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, stars INTEGER NOT NULL)';

describe('access keys and the MCP server', () => {
  let t: TestApp;
  let user: TestUser;
  let shop: Awaited<ReturnType<typeof createShop>>;
  const open: Client[] = [];

  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(async () => {
    user = await t.newUser();
    shop = await createShop(user);
  });
  afterEach(async () => {
    await Promise.all(open.splice(0).map((c) => c.close()));
  });
  afterAll(() => t.app.close());

  const newKey = async (limits: Partial<CreateAccessKeyRequest> = {}, by = user): Promise<CreatedAccessKey> =>
    (await by.post('/access-keys', { name: 'Claude', schemaIds: [shop.schema.id], ...limits }).expect(201)).body.data;

  let ip = 0;
  async function connect(key: string) {
    const client = new Client({ name: 'test', version: '1' });
    const url = new URL('/api/mcp', await t.app.getUrl());
    await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { Authorization: `Bearer ${key}`, 'X-Forwarded-For': `192.0.2.${++ip}` } } }));
    open.push(client);
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const result = await client.callTool({ name, arguments: args });
      const { text } = (result.content as Array<{ text: string }>)[0];
      return { failed: result.isError === true, text, data: result.isError ? undefined : JSON.parse(text) };
    };
    return { call, tools: async () => (await client.listTools()).tools.map((x) => x.name).sort() };
  }
  const log = async (): Promise<AccessLogEntry[]> => (await user.get('/access-keys/log').expect(200)).body.data;
  const waiting = async (): Promise<Proposal[]> => (await user.get(`/schemas/${shop.schema.id}/proposals`).expect(200)).body.data;

  it('shows a key once, and keeps only its hash', async () => {
    const made = await newKey();
    expect(made.key).toMatch(/^rlx_[\w-]{43}$/);
    expect(made).toMatchObject({ name: 'Claude', keyEnd: made.key.slice(-4), status: 'active', canPropose: false, canGenerate: false, schemas: [{ id: shop.schema.id, name: 'shop' }], connections: [], lastUsedAt: null });
    const { body } = await user.get('/access-keys').expect(200);
    const { key, ...rest } = made;
    expect(body.data).toEqual([rest]);
    const rows = await t.app.get(DrizzleService).db.select().from(accessKeys);
    expect(JSON.stringify(rows)).not.toContain(key);
  });

  it('a key that only reads has no other tools', async () => {
    const other = (await user.post('/schemas', { name: 'payroll' }).expect(201)).body.data;
    const { call, tools } = await connect((await newKey()).key);
    expect(await tools()).toEqual(['get_schema', 'list_schemas']);
    expect((await call('list_schemas')).data.schemas).toEqual([{ id: shop.schema.id, name: 'shop', description: 'A shop', tables: 3 }]);
    const { data } = await call('get_schema', { schemaId: shop.schema.id });
    const orders = data.tables.find((x: { name: string }) => x.name === 'orders');
    expect(orders.columns[1]).toMatchObject({ name: 'user_id', type: 'UUID', required: true, references: { column: 'users.id' } });

    // The same answer for one it may not see and one that isn't there
    const refused = await call('get_schema', { schemaId: other.id });
    expect(refused).toMatchObject({ failed: true });
    expect((await call('get_schema', { schemaId: MISSING_ID })).text).toBe(refused.text);
    await call('propose_change', { schemaId: shop.schema.id, summary: 'x', sql: REVIEWS }).catch(() => undefined);
    expect(await waiting()).toEqual([]);

    const entries = await log();
    expect(entries.map((e) => [e.tool, e.ok])).toEqual([['get_schema', false], ['get_schema', false], ['get_schema', true], ['list_schemas', true]]);
    expect(entries[2]).toMatchObject({ keyName: 'Claude', detail: 'shop' });
    expect((await user.get('/access-keys').expect(200)).body.data[0].lastUsedAt).not.toBeNull();
  });

  it('never reaches another user’s data, even with every schema allowed', async () => {
    const stranger = await t.newUser();
    const { call } = await connect((await newKey({ schemaIds: null, canPropose: true, canGenerate: true }, stranger)).key);
    expect((await call('list_schemas')).data.schemas).toEqual([]);
    for (const [name, args] of [['get_schema', {}], ['propose_change', { summary: 'x', sql: REVIEWS }], ['generate_data', {}]] as const) {
      expect(await call(name, { schemaId: shop.schema.id, ...args })).toMatchObject({ failed: true });
    }
    expect(await waiting()).toEqual([]);
    // Nor can a key be made for them
    await stranger.post('/access-keys', { name: 'x', schemaIds: [shop.schema.id] }).expect(404);
    const connection = (await user.post('/connections', targetConnection()).expect(201)).body.data;
    await stranger.post('/access-keys', { name: 'x', schemaIds: null, canGenerate: true, connectionIds: [connection.id] }).expect(404);
    // Nor someone's key deleted, or their log read
    const mine = await newKey();
    await stranger.delete(`/access-keys/${mine.id}`).expect(404);
    expect((await user.get('/access-keys/log').expect(200)).body.data).toEqual([]);
  });

  it('a proposal waits, and changes nothing until the user says yes', async () => {
    const { key } = await newKey({ canPropose: true });
    const { call } = await connect(key);
    const made = await call('propose_change', { schemaId: shop.schema.id, summary: 'Customers can review', sql: `${REVIEWS}; CREATE INDEX x ON reviews (stars)`, fakeData: [{ table: 'users', column: 'email', provider: 'internet.email' }] });
    expect(made.data).toMatchObject({ status: 'pending', does: expect.arrayContaining(['CREATE TABLE reviews', 'reviews.user_id → users.id']), notPossible: [expect.stringContaining('CREATE INDEX')] });
    expect(made.data.next).toContain(`/schemas/${shop.schema.id}?panel=proposals`);
    expect((await user.get(`/schemas/${shop.schema.id}`)).body.data).toEqual(shop.schema);

    const [proposal] = await waiting();
    expect(proposal).toMatchObject({ id: made.data.proposalId, from: 'Claude', summary: 'Customers can review', status: 'pending', decidedAt: null });
    expect(proposal).not.toHaveProperty('accessKeyId');

    const stranger = await t.newUser();
    await stranger.post(`/proposals/${proposal.id}/decision`, { accept: true }).expect(404);
    await user.post(`/proposals/${proposal.id}/decision`, { accept: false }).expect(200);
    await user.post(`/proposals/${proposal.id}/decision`, { accept: true }).expect(409);
    expect(await waiting()).toEqual([]);
    expect((await call('get_schema', { schemaId: shop.schema.id })).data.yourProposals).toEqual([{ id: proposal.id, summary: 'Customers can review', status: 'refused' }]);
  });

  it('says why a proposal does not fit', async () => {
    const { call } = await connect((await newKey({ canPropose: true })).key);
    const result = await call('propose_change', { schemaId: shop.schema.id, summary: 'x', sql: 'ALTER TABLE nowhere ADD COLUMN a INT' });
    expect(result).toMatchObject({ failed: true, text: expect.stringContaining('"nowhere" is not in this schema') });
    expect(await call('propose_change', { schemaId: shop.schema.id, summary: 'x' })).toMatchObject({ failed: true });
    expect(await waiting()).toEqual([]);
  });

  it('makes rows as a file', async () => {
    const { call, tools } = await connect((await newKey({ canGenerate: true })).key);
    expect(await tools()).toEqual(['generate_data', 'get_generation', 'get_schema', 'list_schemas']);
    const args = { schemaId: shop.schema.id, rows: { users: 5, orders: 20 }, defaultRows: 2, seed: 7 };
    const { data } = await call('generate_data', args);
    expect(data).toMatchObject({ status: 'completed', rows: 27, into: 'file' });
    const { data: withFile } = await call('get_generation', { generationId: data.generationId, includeFile: true });
    expect(withFile.file).toContain('INSERT INTO "orders"');
    expect(await call('generate_data', { ...args, rows: { nope: 1 } })).toMatchObject({ failed: true, text: expect.stringContaining('no table called nope') });

    // Another key of the same user, for another schema, can't read it
    const other = (await user.post('/schemas', { name: 'other' }).expect(201)).body.data;
    const second = await connect((await newKey({ schemaIds: [other.id], canGenerate: true })).key);
    expect(await second.call('get_generation', { generationId: data.generationId })).toMatchObject({ failed: true });
  });

  it('fills only a database it was given, and never repeats what that database says', async () => {
    await resetTarget();
    const allowed = (await user.post('/connections', { ...targetConnection(), name: 'Test' }).expect(201)).body.data;
    const other = (await user.post('/connections', { ...targetConnection(), name: 'Production' }).expect(201)).body.data;
    const { call } = await connect((await newKey({ canGenerate: true, connectionIds: [allowed.id] })).key);
    expect((await call('list_databases')).data.databases).toEqual([{ id: allowed.id, name: 'Test', dialect: 'postgresql' }]);
    const args = { schemaId: shop.schema.id, defaultRows: 3 };
    expect(await call('generate_data', { ...args, databaseId: other.id })).toMatchObject({ failed: true });

    // The tables aren't there yet
    const { data: failed } = await call('generate_data', { ...args, databaseId: allowed.id });
    expect(failed).toMatchObject({ status: 'failed', into: 'database', error: expect.stringContaining('The user can read why') });

    const { fingerprint } = (await user.post('/migration/compare', { schemaId: shop.schema.id, connectionId: allowed.id }).expect(200)).body.data;
    await user.post('/migration/update', { schemaId: shop.schema.id, connectionId: allowed.id, fingerprint }).expect(201);
    expect((await call('generate_data', { ...args, databaseId: allowed.id })).data).toMatchObject({ status: 'completed', rows: 9 });
    expect(await queryTarget('SELECT COUNT(*)::int AS n FROM users')).toEqual([{ n: 3 }]);
  });

  it('stops working when it is deleted, out of date, or the password changes', async () => {
    const [gone, old, ended] = [await newKey(), await newKey(), await newKey()];
    const status = async (key: string) => (await t.call('post', '/mcp', { token: key, body: {} })).status;
    for (const { key } of [gone, old, ended]) expect(await status(key)).not.toBe(401);

    await user.delete(`/access-keys/${gone.id}`).expect(200);
    expect(await status(gone.key)).toBe(401);
    const { eq } = await import('drizzle-orm');
    await t.app.get(DrizzleService).db.update(accessKeys).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(accessKeys.id, old.id));
    expect(await status(old.key)).toBe(401);
    expect(await status(ended.key)).not.toBe(401);
    const session = (await user.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'another good password' }).expect(200)).body.data;
    expect(await status(ended.key)).toBe(401);
    const { body } = await t.call('get', '/access-keys', { token: session.token });
    expect(Object.fromEntries(body.data.map((k: CreatedAccessKey) => [k.id, k.status]))).toEqual({ [old.id]: 'ended', [ended.id]: 'ended' });
  });

  it('a key opens nothing else, and a session does not open this', async () => {
    const { key } = await newKey({ schemaIds: null, canPropose: true, canGenerate: true });
    await t.call('get', '/schemas', { token: key }).expect(401);
    await t.call('post', '/access-keys', { token: key, body: { name: 'x', schemaIds: null } }).expect(401);
    const res = await t.call('post', '/mcp', { token: user.session.token, body: {} }).expect(401);
    expect(res.headers['www-authenticate']).toBe('Bearer');
    await t.call('post', '/mcp', { body: {} }).expect(401);
    // No stream to listen to
    expect((await t.call('get', '/mcp', { token: key })).status).toBe(405);
  });
});
