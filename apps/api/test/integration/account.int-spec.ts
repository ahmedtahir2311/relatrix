import { sql } from 'drizzle-orm';
import { buildSample, type GenerationJob } from '@relatrix/contracts';
import { DrizzleService } from '../../src/database/drizzle.service';
import { FileStore } from '../../src/integrations/files/file-store';
import { exportKey } from '../../src/modules/generation/generation.queue';
import { PASSWORD, startApp, type TestApp, type TestUser } from './support/app';
import { createShop } from './support/shop-schema';
import { targetConnection } from './support/target-db';

describe('deleting an account', () => {
  let t: TestApp;
  let files: FileStore;
  beforeAll(async () => {
    t = await startApp();
    files = t.app.get(FileStore, { strict: false });
  });
  afterAll(() => t.app.close());

  const rows = async (query: ReturnType<typeof sql>) => (await t.app.get(DrizzleService).db.execute(query)).rows;
  const remove = (user: TestUser, password = PASSWORD) => user.post('/account/delete', { password });
  async function generate(user: TestUser, schemaId: string): Promise<string> {
    const { id } = (await user.post('/generation/start', { schemaId }).expect(201)).body.data as GenerationJob;
    for (let i = 0; i < 400; i++) {
      const { status } = (await user.get(`/generation/jobs/${id}`).expect(200)).body.data as GenerationJob;
      if (status === 'completed') return id;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Job ${id} did not finish`);
  }
  const hasFile = async (id: string): Promise<boolean> => {
    const file = await files.read(exportKey(id));
    file?.destroy();
    return file !== null;
  };

  it('takes everything with it, and nothing of anyone else', async () => {
    const [user, other] = [await t.newUser(), await t.newUser()];
    const [{ schema }, kept] = [await createShop(user), await createShop(other)];
    await user.post(`/schemas/${schema.id}/versions`, { label: 'one' }).expect(201);
    await user.post('/connections', targetConnection()).expect(201);
    const { key } = (await user.post('/access-keys', { name: 'Claude', schemaIds: null }).expect(201)).body.data;
    await user.post('/migration/jobs', { schemaId: schema.id, format: 'SQL_FILE', dialect: 'mysql' }).expect(201);
    const [job, keptJob] = [await generate(user, schema.id), await generate(other, kept.schema.id)];
    expect(await hasFile(job)).toBe(true);

    await remove(user).expect(200);

    await user.get('/auth/me').expect(401);
    await t.call('post', '/auth/refresh', { body: { refreshToken: user.session.refreshToken } }).expect(401);
    await t.call('post', '/auth/sign-in', { body: { email: user.email, password: PASSWORD } }).expect(401);
    await t.call('post', '/mcp', { token: key, body: {} }).expect(401);
    expect(await hasFile(job)).toBe(false);
    const owned = await rows(sql`SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'`);
    expect(owned.length).toBeGreaterThan(5);
    for (const { table_name } of owned) {
      const left = await rows(sql`SELECT 1 FROM ${sql.identifier(table_name as string)} WHERE user_id = ${user.session.user.id}`);
      expect([table_name, left.length]).toEqual([table_name, 0]);
    }

    await other.get(`/schemas/${kept.schema.id}`).expect(200);
    expect(await hasFile(keptJob)).toBe(true);
    // The address is free again
    await t.call('post', '/auth/sign-up', { body: { email: user.email, name: 'Again', password: PASSWORD } }).expect(201);
  });

  // A new table that keeps users' data must not stop this, or stay behind
  it('every table that names a user goes with them', async () => {
    const rules = await rows(sql`
      SELECT c.conrelid::regclass::text AS name, c.confdeltype::text AS rule FROM pg_constraint c
      WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass`);
    expect(rules.length).toBeGreaterThan(5);
    for (const { name, rule } of rules) expect([name, rule]).toEqual([name, 'c']);
  });

  it('needs the password, and leaves the session alone without it', async () => {
    const user = await t.newUser();
    await remove(user, 'nope').expect(400);
    await user.post('/account/delete', {}).expect(400);
    await user.get('/auth/me').expect(200);
  });

  it('works before the email is confirmed', async () => {
    await remove(await t.newUser({ confirmed: false })).expect(200);
  });

  it('ends a job that is going, which leaves no file', async () => {
    const user = await t.newUser();
    const schema = (await user.post('/schemas', { name: 'saas', design: buildSample('saas') }).expect(201)).body.data;
    const { id } = (await user.post('/generation/start', { schemaId: schema.id, batchSize: 20_000 }).expect(201)).body.data;
    for (let i = 0; i < 200; i++) {
      if ((await user.get(`/generation/jobs/${id}`)).body.data.status === 'running') break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await remove(user).expect(200);
    // The worker takes the next job only when it is done with this one
    const other = await t.newUser();
    await generate(other, (await createShop(other)).schema.id);
    expect(await hasFile(id)).toBe(false);
  });

  it('deletes nothing when a file can’t be deleted, and can be tried again', async () => {
    const user = await t.newUser();
    const { schema } = await createShop(user);
    await generate(user, schema.id);
    const broken = jest.spyOn(files, 'delete').mockRejectedValueOnce(new Error('bucket secret-name is down'));
    const { body } = await remove(user).expect(503);
    expect(body.error.message).toContain('still there');
    expect(JSON.stringify(body)).not.toContain('secret-name');
    broken.mockRestore();
    await user.get(`/schemas/${schema.id}`).expect(200);
    await remove(user).expect(200);
  });
});
