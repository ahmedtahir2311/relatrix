import type { GenerationJob } from '@relatrix/contracts';
import { startApp, type TestApp, type TestUser } from './support/app';
import { mysqlConnection, mysqlUrl, queryMysql, resetMysql } from './support/mysql';
import { createShop } from './support/shop-schema';

jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  resolvePublicAddress: async () => '127.0.0.1',
}));

// Runs when TEST_MYSQL_URL is set, as it is in CI
(mysqlUrl() ? describe : describe.skip)('MySQL (needs TEST_MYSQL_URL)', () => {
  let t: TestApp;
  let user: TestUser;
  let connectionId: string;
  let schemaId: string;
  beforeAll(async () => {
    t = await startApp();
    user = await t.newUser();
    connectionId = (await user.post('/connections', mysqlConnection()).expect(201)).body.data.id;
  });
  beforeEach(async () => {
    await resetMysql();
    schemaId = (await createShop(user)).schema.id;
  });
  afterAll(() => t.app.close());

  const apply = (mode: string) => user.post('/migration/jobs', { schemaId, format: 'DIRECT_APPLY', connectionId, mode });
  async function generate(body: object): Promise<GenerationJob> {
    const { id } = (await user.post('/generation/start', { schemaId, batchSize: 20, ...body }).expect(201)).body.data;
    for (let i = 0; i < 400; i++) {
      const job = (await user.get(`/generation/jobs/${id}`).expect(200)).body.data as GenerationJob;
      if (!['pending', 'running'].includes(job.status)) return job;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('The job did not finish');
  }

  it('connects', async () => {
    const { body } = await user.post(`/connections/${connectionId}/test`).expect(200);
    expect(body.data).toMatchObject({ ok: true, serverVersion: expect.stringMatching(/^MySQL \d/) });
  });

  it('says to turn on SSL for a user the server has not seen', async () => {
    await queryMysql("DROP USER IF EXISTS 'fresh'@'%'; CREATE USER 'fresh'@'%' IDENTIFIED BY 'pw'");
    const { name: _name, ...credentials } = mysqlConnection();
    const { body } = await user.post('/connections/probe', { ...credentials, username: 'fresh', password: 'pw' }).expect(200);
    expect(body.data).toMatchObject({ ok: false, error: expect.stringContaining('Turn on SSL') });
  });

  it('refuses a self-signed certificate unless the connection accepts them', async () => {
    const { name: _name, ...credentials } = mysqlConnection();
    const probe = async (extra: object) => (await user.post('/connections/probe', { ...credentials, ...extra }).expect(200)).body.data;
    expect(await probe({ ssl: true })).toMatchObject({ ok: false, error: expect.stringContaining('Accept self-signed certificates') });
    expect(await probe({ ssl: true, sslAllowSelfSigned: true })).toMatchObject({ ok: true });
  });

  it('creates every column type, and safe mode can run again', async () => {
    await apply('safe').expect(201);
    await queryMysql("INSERT INTO users (id, email) VALUES ('u1', 'a@example.com')");
    await apply('safe').expect(201);
    expect(await queryMysql('SELECT * FROM users')).toHaveLength(1);
    const columns = await queryMysql("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'everything'");
    expect(columns).toHaveLength(12);
    await expect(queryMysql("INSERT INTO orders (id, user_id) VALUES ('o1', 'nope')")).rejects.toThrow(/foreign key/i);
  });

  it('replace rebuilds the tables', async () => {
    await apply('replace').expect(201);
    await queryMysql("INSERT INTO users (id, email) VALUES ('u1', 'a@example.com')");
    await apply('replace').expect(201);
    expect(await queryMysql('SELECT * FROM users')).toEqual([]);
  });

  it('seeds every column type', async () => {
    await apply('safe').expect(201);
    const job = await generate({ exportFormat: 'DIRECT_SEED', connectionId, locale: 'ja' });
    expect(job).toMatchObject({ status: 'completed', errorInfo: null });
    expect(await queryMysql('SELECT * FROM everything')).toHaveLength(20);
    expect(await queryMysql('SELECT 1 FROM orders JOIN users ON users.id = orders.user_id')).toHaveLength(20);
  });

  it('downloads SQL that MySQL accepts', async () => {
    await apply('safe').expect(201);
    const job = await generate({ exportFormat: 'SQL', dialect: 'mysql' });
    const file = await user
      .get(`/generation/jobs/${job.id}/export`)
      .buffer(true)
      .parse((res, done) => {
        let text = '';
        res.on('data', (chunk) => (text += chunk));
        res.on('end', () => done(null, text));
      })
      .expect(200);
    await queryMysql(file.body as string);
    expect(await queryMysql('SELECT * FROM users')).toHaveLength(20);
  });

  it('runs SQL: rows, counts for writes, and errors in words', async () => {
    const run = (sql: string) => user.post(`/connections/${connectionId}/execute`, { sql });
    await run('CREATE TABLE notes (id int)').expect(200);
    expect((await run('INSERT INTO notes VALUES (1), (2)').expect(200)).body.data).toMatchObject({ rowCount: 2, rows: [] });
    expect((await run('SELECT * FROM notes').expect(200)).body.data).toMatchObject({ rowCount: 2, fields: [{ name: 'id' }] });
    expect((await run('SELEC 1').expect(400)).body.error.message).toContain('SQL syntax');
  });
});
