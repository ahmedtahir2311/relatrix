import { buildSample, type Integrations, type LabRun } from '@relatrix/contracts';
import { env } from '../../src/config/env';
import { DrizzleService } from '../../src/database/drizzle.service';
import { EmailService } from '../../src/integrations/email/email.service';
import * as sentry from '../../src/integrations/errors/sentry-project';
import { resolvePublicAddress } from '../../src/integrations/target-db/ssrf-guard';
import { startApp, type TestApp, type TestUser } from './support/app';
import { queryTarget, resetTarget } from './support/target-db';

// The test servers are on localhost, which the guard rightly refuses
jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  ...jest.requireActual('../../src/integrations/target-db/ssrf-guard'),
  resolvePublicAddress: jest.fn(),
}));
const realGuard = jest.requireActual('../../src/integrations/target-db/ssrf-guard').resolvePublicAddress;

const SANDBOX = process.env.SANDBOX_DATABASE_URL!;
const KEY = 'sk-test-0123456789-abcdefgh-WXYZ';

describe('integrations', () => {
  let t: TestApp;
  let user: TestUser;
  const realFetch = globalThis.fetch;
  const provider = jest.fn();
  beforeAll(async () => {
    t = await startApp();
    await resetTarget();
    globalThis.fetch = provider;
  });
  beforeEach(async () => {
    provider.mockReset().mockImplementation(async () => new Response('{}'));
    (resolvePublicAddress as jest.Mock).mockReset().mockResolvedValue('127.0.0.1');
    user = await t.newUser();
  });
  afterEach(() => {
    env.SANDBOX_DATABASE_URL = SANDBOX;
  });
  afterAll(async () => {
    globalThis.fetch = realFetch;
    await t.app.close();
  });

  const list = async (as = user): Promise<Integrations> => (await as.get('/integrations').expect(200)).body.data;
  const refusal = async (url: string, status = 400) => (await user.put('/integrations/sandbox', { url }).expect(status)).body.error.message as string;

  it('starts empty, and says what the server has without saying to what', async () => {
    expect(await list()).toEqual({ ai: null, sandbox: null, email: null, errors: null, server: { sandbox: true, email: true, errorTracking: false } });
  });

  it('needs a session', async () => {
    await t.call('get', '/integrations').expect(401);
    await t.call('put', '/integrations/ai', { body: { provider: 'openai', apiKey: KEY } }).expect(401);
  });

  it('saves a key that works, encrypted, and never gives it back', async () => {
    const res = await user.put('/integrations/ai', { provider: 'openai', apiKey: ` ${KEY} ` }).expect(200);
    expect(res.body.data.ai).toEqual({ provider: 'openai', keyEnd: 'WXYZ', savedAt: expect.any(String) });
    expect(JSON.stringify(res.body)).not.toContain(KEY);
    const { rows } = await t.app.get(DrizzleService).db.execute('SELECT * FROM integrations');
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain(KEY);

    await user.put('/integrations/ai', { provider: 'anthropic', apiKey: `${KEY}2` }).expect(200);
    expect((await list()).ai).toMatchObject({ provider: 'anthropic', keyEnd: 'XYZ2' });
  });

  it('keeps the old key when the new one is refused', async () => {
    await user.put('/integrations/ai', { provider: 'openai', apiKey: KEY }).expect(200);
    provider.mockImplementation(async () => new Response('{}', { status: 401 }));
    await user.put('/integrations/ai', { provider: 'openai', apiKey: `${KEY}-bad` }).expect(400);
    expect((await list()).ai?.keyEnd).toBe('WXYZ');
  });

  it.each([{ provider: 'other', apiKey: KEY }, { provider: 'openai', apiKey: 'short' }, { provider: 'openai', apiKey: `${KEY}\r\nX-Evil: 1` }])('refuses %j', async (body) => {
    await user.put('/integrations/ai', body).expect(400);
    expect(provider).not.toHaveBeenCalled();
  });

  it('keeps users apart', async () => {
    await user.put('/integrations/ai', { provider: 'openai', apiKey: KEY }).expect(200);
    const other = await t.newUser();
    expect((await list(other)).ai).toBeNull();
    await other.delete('/integrations/ai').expect(404);
    expect((await list()).ai).not.toBeNull();
  });

  it('disconnects', async () => {
    await user.put('/integrations/ai', { provider: 'openai', apiKey: KEY }).expect(200);
    await user.delete('/integrations/ai').expect(200);
    expect((await list()).ai).toBeNull();
    await user.delete('/integrations/ai').expect(404);
    await user.delete('/integrations/other').expect(400);
  });

  describe('email', () => {
    const MAIL = { host: 'smtp.example.com', port: 587, username: 'me', password: 'mail-secret-1', from: 'me@example.com' };
    let sendTest: jest.SpyInstance;
    beforeEach(() => {
      sendTest = jest.spyOn(t.app.get(EmailService), 'sendTest').mockReset().mockResolvedValue();
    });
    afterEach(() => jest.restoreAllMocks());

    it('needs the account password, then sends a test to the account and saves it encrypted', async () => {
      await user.put('/integrations/email', { ...MAIL, accountPassword: 'not-it' }).expect(403);
      expect(sendTest).not.toHaveBeenCalled();
      const res = await user.put('/integrations/email', { ...MAIL, accountPassword: user.password }).expect(200);
      expect(sendTest).toHaveBeenCalledWith(user.email, expect.objectContaining({ host: MAIL.host, address: '127.0.0.1' }));
      expect(res.body.data.email).toEqual({ host: MAIL.host, port: 587, username: 'me', from: MAIL.from, savedAt: expect.any(String) });
      const { rows } = await t.app.get(DrizzleService).db.execute('SELECT * FROM integrations');
      expect(JSON.stringify([res.body, rows])).not.toContain(MAIL.password);
    });

    it('is what a password reset goes through', async () => {
      await user.put('/integrations/email', { ...MAIL, accountPassword: user.password }).expect(200);
      const reset = jest.spyOn(t.app.get(EmailService), 'sendPasswordReset').mockResolvedValue();
      await t.call('post', '/auth/forgot-password', { body: { email: user.email } });
      for (let i = 0; i < 100 && !reset.mock.calls.length; i++) await new Promise((r) => setTimeout(r, 50));
      expect(reset).toHaveBeenCalledWith(user.email, expect.any(String), expect.objectContaining({ host: MAIL.host, password: MAIL.password }));
    });

    it('refuses our own network', async () => {
      (resolvePublicAddress as jest.Mock).mockImplementation(realGuard);
      await user.put('/integrations/email', { ...MAIL, host: 'localhost', accountPassword: user.password }).expect(400);
      expect(sendTest).not.toHaveBeenCalled();
      expect((await list()).email).toBeNull();
    });
  });

  describe('error reports', () => {
    const DSN = 'https://abcdef0123@o1.ingest.sentry.io/42';
    const crash = { name: 'TypeError', message: 'x is not a function', page: '/schemas' };
    let send: jest.SpyInstance;
    beforeEach(() => {
      jest.spyOn(sentry, 'checkSentry').mockResolvedValue();
      send = jest.spyOn(sentry, 'sendToSentry').mockResolvedValue(200);
    });
    afterEach(() => jest.restoreAllMocks());
    const settle = () => new Promise((r) => setTimeout(r, 500));

    it('saves a DSN without giving it back, and passes crashes on for this user only', async () => {
      const res = await user.put('/integrations/errors', { dsn: DSN }).expect(200);
      expect(res.body.data.errors).toEqual({ host: 'o1.ingest.sentry.io', projectId: '42', savedAt: expect.any(String) });
      expect(JSON.stringify(res.body)).not.toContain('abcdef0123');
      await user.post('/integrations/errors/reports', crash).expect(202);
      const other = await t.newUser();
      await other.post('/integrations/errors/reports', crash).expect(202);
      await settle();
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(DSN, expect.objectContaining({ type: 'TypeError', where: '/schemas' }));
    });

    it('hears of a run that failed', async () => {
      await user.put('/integrations/errors', { dsn: DSN }).expect(200);
      const schema = (await user.post('/schemas', { name: 'shop', design: buildSample('shop') }).expect(201)).body.data;
      env.SANDBOX_DATABASE_URL = SANDBOX.replace(':password@', ':wrong@');
      await user.post('/lab/runs', { kind: 'queries', schemaId: schema.id, queries: ['SELECT 1'], rowsPerTable: 100 }).expect(201);
      for (let i = 0; i < 50 && !send.mock.calls.length; i++) await settle();
      expect(send).toHaveBeenCalledWith(DSN, expect.objectContaining({ type: 'Lab run failed', where: 'lab queries' }));
    });

    it('refuses what is not a DSN, and a page with a query', async () => {
      await user.put('/integrations/errors', { dsn: 'http://k@127.0.0.1/1' }).expect(400);
      await user.post('/integrations/errors/reports', { ...crash, page: '/reset-password?token=x' }).expect(400);
      await t.call('post', '/integrations/errors/reports', { body: crash }).expect(401);
    });
  });

  describe('a test database', () => {
    it('refuses our own network', async () => {
      (resolvePublicAddress as jest.Mock).mockImplementation(realGuard);
      expect(await refusal(SANDBOX)).toMatch(/Refusing to connect/);
      expect((await list()).sandbox).toBeNull();
    });

    it('refuses what it could not use, and says why', async () => {
      expect(await refusal(SANDBOX.replace(':password@', ':wrong@'))).toContain('password authentication failed');
      // This server also holds the target database of these tests
      expect(await refusal(process.env.DATABASE_URL!)).toContain('already holds other databases');
      const role = `plain_${Date.now()}`;
      await queryTarget(`CREATE ROLE ${role} LOGIN PASSWORD 'x'`);
      try {
        const url = new URL(process.env.DATABASE_URL!);
        url.username = role;
        url.password = 'x';
        expect(await refusal(url.href)).toContain('not a superuser');
      } finally {
        await queryTarget(`DROP ROLE ${role}`);
      }
      await user.put('/integrations/sandbox', { url: 'mysql://u:p@h/x' }).expect(400);
      await user.put('/integrations/sandbox', { url: 'postgresql://h/x' }).expect(400);
      expect((await list()).sandbox).toBeNull();
    });

    it('switches the Lab on for this user only, and its runs use it', async () => {
      env.SANDBOX_DATABASE_URL = undefined;
      const schema = (await user.post('/schemas', { name: 'shop', design: buildSample('shop') }).expect(201)).body.data;
      const request = { kind: 'queries', schemaId: schema.id, queries: ['SELECT 1'], rowsPerTable: 100 };
      expect((await user.get('/lab').expect(200)).body.data).toEqual({ sandbox: false });
      expect((await user.post('/lab/runs', request).expect(503)).body.error.message).toContain('Integrations');

      const saved = await user.put('/integrations/sandbox', { url: SANDBOX }).expect(200);
      expect(saved.body.data.sandbox).toMatchObject({ host: 'localhost', username: 'postgres', ssl: false });
      expect(JSON.stringify(saved.body)).not.toContain('password@');
      expect((await user.get('/lab').expect(200)).body.data).toEqual({ sandbox: true });
      const other = await t.newUser();
      expect((await other.get('/lab').expect(200)).body.data).toEqual({ sandbox: false });

      let run: LabRun = (await user.post('/lab/runs', request).expect(201)).body.data;
      while (['pending', 'running'].includes(run.status)) {
        await new Promise((r) => setTimeout(r, 200));
        run = (await user.get(`/lab/runs/${run.id}`).expect(200)).body.data;
      }
      expect(run).toMatchObject({ status: 'completed', error: null });
    });
  });
});

