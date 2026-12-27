import { startApp, MISSING_ID, type TestApp, type TestUser } from './support/app';
import { queryTarget, resetTarget, targetConnection } from './support/target-db';
import { DrizzleService } from '../../src/database/drizzle.service';
import { resolvePublicAddress } from '../../src/integrations/target-db/ssrf-guard';

// The target database is on localhost, which the guard rightly refuses
jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  ...jest.requireActual('../../src/integrations/target-db/ssrf-guard'),
  resolvePublicAddress: jest.fn(),
}));
const realGuard = jest.requireActual('../../src/integrations/target-db/ssrf-guard').resolvePublicAddress;

describe('connections', () => {
  let t: TestApp;
  let user: TestUser;
  beforeAll(async () => {
    t = await startApp();
    await resetTarget();
  });
  beforeEach(async () => {
    (resolvePublicAddress as jest.Mock).mockResolvedValue('127.0.0.1');
    user = await t.newUser();
  });
  afterAll(() => t.app.close());

  const save = async (extra: object = {}) =>
    (await user.post('/connections', { ...targetConnection(), ...extra }).expect(201)).body.data;
  const list = async () => (await user.get('/connections').expect(200)).body;

  it('saves without ever returning the password', async () => {
    const { password, ...shown } = targetConnection();
    const saved = await user.post('/connections', { ...shown, password }).expect(201);
    expect(saved.body.data).toMatchObject({ ...shown, status: 'untested', lastTestedAt: null, lastError: null });
    expect(saved.body.data).not.toHaveProperty('password');
    expect(JSON.stringify((await list()).data)).not.toMatch(/passwordEncrypted|userId/);
  });

  it('encrypts the password at rest', async () => {
    const { id } = await save({ password: 'plain-text-secret' });
    const { rows } = await t.app.get(DrizzleService).db.execute(`SELECT password_encrypted FROM db_connections WHERE id = '${id}'`);
    expect(JSON.stringify(rows)).not.toContain('plain-text-secret');
    expect((await user.get(`/connections/${id}/credentials`).expect(200)).body.data).toEqual({ password: 'plain-text-secret' });
  });

  it.each([{ host: '' }, { port: 0 }, { port: 70_000 }, { dialect: 'oracle' }, { password: '' }, { name: '' }])(
    'refuses %j', async (extra) => {
      await user.post('/connections', { ...targetConnection(), ...extra }).expect(400);
    },
  );

  it('lists oldest first and deletes', async () => {
    const [a, b] = [await save({ name: 'a' }), await save({ name: 'b' })];
    expect(await list()).toMatchObject({ meta: { total: 2 }, data: [{ id: a.id }, { id: b.id }] });
    await user.delete(`/connections/${a.id}`).expect(200);
    expect((await list()).data).toHaveLength(1);
    await user.delete(`/connections/${a.id}`).expect(404);
  });

  it('answers 404 for a connection that does not exist', async () => {
    await user.patch(`/connections/${MISSING_ID}`, { name: 'x' }).expect(404);
    await user.post(`/connections/${MISSING_ID}/test`).expect(404);
    await user.post(`/connections/${MISSING_ID}/execute`, { sql: 'SELECT 1' }).expect(404);
    await user.get(`/connections/${MISSING_ID}/credentials`).expect(404);
  });

  it('tests a connection and remembers the result', async () => {
    const { id } = await save();
    const good = await user.post(`/connections/${id}/test`).expect(200);
    expect(good.body.data).toMatchObject({ ok: true, serverVersion: expect.stringMatching(/^PostgreSQL/) });
    expect((await list()).data[0]).toMatchObject({ status: 'ok', lastTestedAt: expect.any(String), lastError: null });

    await user.patch(`/connections/${id}`, { password: 'wrong' }).expect(200);
    expect((await list()).data[0]).toMatchObject({ status: 'untested', lastTestedAt: null });
    const bad = await user.post(`/connections/${id}/test`).expect(200);
    expect(bad.body.data).toMatchObject({ ok: false, error: expect.stringContaining('password authentication failed') });
    expect((await list()).data[0]).toMatchObject({ status: 'failed', lastError: expect.any(String) });
  });

  it('renaming keeps the test result', async () => {
    const { id } = await save();
    await user.post(`/connections/${id}/test`).expect(200);
    const renamed = await user.patch(`/connections/${id}`, { name: 'renamed' }).expect(200);
    expect(renamed.body.data).toMatchObject({ name: 'renamed', status: 'ok' });
  });

  it('probes credentials without saving them', async () => {
    const { name: _name, ...credentials } = targetConnection();
    expect((await user.post('/connections/probe', credentials).expect(200)).body.data.ok).toBe(true);
    expect((await user.post('/connections/probe', { ...credentials, password: 'wrong' }).expect(200)).body.data.ok).toBe(false);
    expect((await list()).data).toEqual([]);
  });

  describe('running SQL', () => {
    const run = (id: string, sql: string) => user.post(`/connections/${id}/execute`, { sql });

    it('returns rows, and counts for writes', async () => {
      const { id } = await save();
      await run(id, 'CREATE TABLE notes (id int, body text)').expect(200);
      const insert = await run(id, "INSERT INTO notes VALUES (1, 'a;b'), (2, NULL)").expect(200);
      expect(insert.body.data).toMatchObject({ command: 'INSERT', rowCount: 2, rows: [] });
      const select = await run(id, 'SELECT * FROM notes ORDER BY id').expect(200);
      expect(select.body.data).toMatchObject({
        command: 'SELECT', fields: [{ name: 'id' }, { name: 'body' }], rows: [{ id: 1, body: 'a;b' }, { id: 2, body: null }],
      });
      expect(await queryTarget('SELECT * FROM notes')).toHaveLength(2);
      // It answered, so it works
      expect((await list()).data[0]).toMatchObject({ status: 'ok', lastTestedAt: expect.any(String) });
    });

    it('refuses empty and oversized SQL', async () => {
      const { id } = await save();
      await run(id, '').expect(400);
      await run(id, 'x'.repeat(100_001)).expect(400);
    });

    // The SQL page shows error.message, so a typo reads "An unexpected error occurred"
    it('tells the user what is wrong with their SQL', async () => {
      const { id } = await save();
      const { status, body } = await run(id, 'SELEC 1');
      expect(status).toBeLessThan(500);
      expect(body.error.message).toContain('syntax error');
    });
  });

  it.each(['localhost', '127.0.0.1', '169.254.169.254', '10.0.0.1', '::1'])('never connects to %s', async (host) => {
    (resolvePublicAddress as jest.Mock).mockImplementation(realGuard);
    const { name: _name, ...credentials } = targetConnection();
    await user.post('/connections/probe', { ...credentials, host }).expect(400);
    const { id } = await save({ host });
    await user.post(`/connections/${id}/test`).expect(400);
    await user.post(`/connections/${id}/execute`, { sql: 'SELECT 1' }).expect(400);
  });
});
