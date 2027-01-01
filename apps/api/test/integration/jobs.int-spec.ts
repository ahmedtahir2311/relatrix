import type { AddressInfo } from 'net';
import type { Job } from 'bullmq';
import { strFromU8, unzipSync } from 'fflate';
import { buildSample, type GenerationJob } from '@relatrix/contracts';
import { FileStore } from '../../src/integrations/files/file-store';
import { DrizzleService } from '../../src/database/drizzle.service';
import { GenerationProcessor } from '../../src/modules/generation/generation.processor';
import { exportKey, type GenerationJobData } from '../../src/modules/generation/generation.queue';
import { startApp, MISSING_ID, type TestApp, type TestUser } from './support/app';
import { createShop } from './support/shop-schema';
import { queryTarget, resetTarget, targetConnection } from './support/target-db';

// The target database is on localhost, which the guard rightly refuses
jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  resolvePublicAddress: async () => '127.0.0.1',
}));

describe('jobs', () => {
  let t: TestApp;
  let user: TestUser;
  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(async () => {
    user = await t.newUser();
    await resetTarget();
  });
  afterAll(() => t.app.close());

  const saveConnection = async (extra: object = {}) =>
    (await user.post('/connections', { ...targetConnection(), ...extra }).expect(201)).body.data.id as string;
  const start = async (body: object) => (await user.post('/generation/start', body).expect(201)).body.data as GenerationJob;
  async function finish(id: string): Promise<GenerationJob> {
    for (let i = 0; i < 400; i++) {
      const job = (await user.get(`/generation/jobs/${id}`).expect(200)).body.data as GenerationJob;
      if (!['pending', 'running'].includes(job.status)) return job;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`Job ${id} did not finish`);
  }

  describe('generation', () => {
    it('estimates, parents first', async () => {
      const { schema, id } = await createShop(user);
      const { body } = await user.post('/generation/estimate', { schemaId: schema.id, batchSize: 5, tableRowCounts: { [id.users]: 2 } }).expect(200);
      expect(body.data).toMatchObject({ totalRows: 12, perTable: { [id.users]: 2, [id.orders]: 5 } });
      const order: string[] = body.data.insertOrder;
      expect(order.indexOf(id.users)).toBeLessThan(order.indexOf(id.orders));
      expect((await user.get('/generation/jobs')).body.meta.total).toBe(0);
    });

    it.each([
      ['a missing schema', { schemaId: MISSING_ID }, 404],
      ['a bad ID', { schemaId: 'x' }, 400],
      ['too many rows', { schemaId: MISSING_ID, batchSize: 100_001 }, 400],
      ['no rows', { schemaId: MISSING_ID, tableRowCounts: { [MISSING_ID]: 0 } }, 400],
      ['DIRECT_SEED with no connection', { schemaId: MISSING_ID, exportFormat: 'DIRECT_SEED' }, 400],
    ])('refuses %s', async (_case, body, status) => {
      await user.post('/generation/start', body).expect(status);
      await user.post('/generation/estimate', body).expect(status);
    });

    it('refuses more rows than one job can make, for all tables together', async () => {
      const saas = (await user.post('/schemas', { name: 'saas', design: buildSample('saas') }).expect(201)).body.data;
      const { body } = await user.post('/generation/start', { schemaId: saas.id, batchSize: 100_000, realistic: false }).expect(400);
      expect(body.error.message).toBe('That is 600,000 rows. One job can make 500,000 for all tables together, so ask for fewer.');
    });

    it('runs a job and downloads SQL that PostgreSQL accepts', async () => {
      const { schema } = await createShop(user);
      const job = await finish((await start({ schemaId: schema.id, batchSize: 20, seed: 1 })).id);
      expect(job).toMatchObject({ status: 'completed', rowsGenerated: 60, errorInfo: null, schemaName: 'shop' });
      expect(JSON.stringify(job)).not.toContain('INSERT INTO');

      const file = await user.get(`/generation/jobs/${job.id}/export`).buffer(true).parse(readText).expect(200);
      expect(file.headers['content-type']).toContain('application/sql');
      expect(file.headers['content-disposition']).toBe(`attachment; filename="${job.exportInfo!.fileName}"`);
      const ddl = await user.post('/migration/preview', { schemaId: schema.id }).expect(200);
      await queryTarget(ddl.body.data.fullSql);
      await queryTarget(file.body);
      expect(await queryTarget('SELECT 1 FROM orders JOIN users ON users.id = orders.user_id')).toHaveLength(20);
    });

    it('exports JSON and CSV', async () => {
      const { schema } = await createShop(user);
      const json = await finish((await start({ schemaId: schema.id, batchSize: 2, exportFormat: 'JSON' })).id);
      const asJson = await user.get(`/generation/jobs/${json.id}/export`).expect(200).expect('Content-Type', /json/);
      expect(Object.keys(asJson.body).sort()).toEqual(['everything', 'orders', 'users']);
      expect(asJson.body.users).toHaveLength(2);

      const csv = await finish((await start({ schemaId: schema.id, batchSize: 2, exportFormat: 'CSV' })).id);
      const asCsv = await user.get(`/generation/jobs/${csv.id}/export`).buffer(true).parse(readBytes).expect(200).expect('Content-Type', /zip/);
      expect(asCsv.headers['content-disposition']).toBe(`attachment; filename="${csv.exportInfo!.fileName}"`);
      expect(asCsv.body).toHaveLength(csv.exportInfo!.fileSizeBytes);
      const files = unzipSync(asCsv.body as Buffer);
      expect(Object.keys(files).sort()).toEqual(['everything.csv', 'orders.csv', 'users.csv']);
      expect(strFromU8(files['users.csv'])).toMatch(/^id,email\n/);
    });

    it('seeds a connected database', async () => {
      const { schema } = await createShop(user);
      const connectionId = await saveConnection();
      await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId }).expect(201);
      const job = await finish((await start({ schemaId: schema.id, batchSize: 4, exportFormat: 'DIRECT_SEED', connectionId })).id);
      expect(job.exportInfo?.directSeed).toMatchObject({ connectionId, rowsInserted: 12 });
      expect(await queryTarget('SELECT * FROM everything')).toHaveLength(4);
      await user.get(`/generation/jobs/${job.id}/export`).expect(200);
    });

    it('seeds many rows, or none when one is refused', async () => {
      const { schema } = await createShop(user);
      const connectionId = await saveConnection();
      await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId }).expect(201);
      const seed = async () => finish((await start({ schemaId: schema.id, batchSize: 2_500, exportFormat: 'DIRECT_SEED', connectionId })).id);
      expect(await seed()).toMatchObject({ status: 'completed', rowsGenerated: 7_500 });
      const count = async () => (await queryTarget('SELECT (SELECT COUNT(*) FROM users)::int + (SELECT COUNT(*) FROM orders)::int AS n'))[0].n;
      expect(await count()).toBe(5_000);
      // Fails in the last table, after the others were sent
      await queryTarget('ALTER TABLE orders ADD CONSTRAINT full_now CHECK (false) NOT VALID');
      expect(await seed()).toMatchObject({ status: 'failed', errorInfo: { message: expect.stringContaining('full_now') } });
      expect(await count()).toBe(5_000);
    });

    it('keeps the file outside the database, and deletes it with the job', async () => {
      const { schema } = await createShop(user);
      const { id } = await finish((await start({ schemaId: schema.id, batchSize: 2 })).id);
      const { rows } = await t.app.get(DrizzleService).db.execute(`SELECT export_info FROM generation_jobs WHERE id = '${id}'`);
      expect(Object.keys(rows[0].export_info as object).sort()).toEqual(['downloadUrl', 'fileName', 'fileSizeBytes', 'format']);
      const files = t.app.get(FileStore, { strict: false });
      (await files.read(exportKey(id)))!.destroy();
      await user.delete(`/generation/jobs/${id}/record`).expect(200);
      expect(await files.read(exportKey(id))).toBeNull();
    });

    it('answers 404 when the file is gone', async () => {
      const { schema } = await createShop(user);
      const { id } = await finish((await start({ schemaId: schema.id, batchSize: 2 })).id);
      await t.app.get(FileStore, { strict: false }).delete(exportKey(id));
      await user.get(`/generation/jobs/${id}/export`).expect(404);
    });

    it.each([
      ['SQL', { sql: 'SELECT 1;' }, 'SELECT 1;'],
      ['JSON', { json: { users: [{ id: 1 }] } }, '{"users":[{"id":1}]}'],
      ['CSV', { csv: { users: 'id\n1' } }, 'id\n1'],
    ])('still downloads a %s export that an older version kept in the database', async (format, content, expected) => {
      const { schema } = await createShop(user);
      const { id } = await finish((await start({ schemaId: schema.id, batchSize: 2 })).id);
      const info = { format, fileName: 'old.sql', fileSizeBytes: 9, downloadUrl: '', ...content };
      await t.app.get(DrizzleService).db.execute(`UPDATE generation_jobs SET export_info = '${JSON.stringify(info)}' WHERE id = '${id}'`);
      const file = (await user.get(`/generation/jobs/${id}/export`).buffer(true).parse(readBytes).expect(200)).body as Buffer;
      expect(format === 'CSV' ? strFromU8(unzipSync(file)['users.csv']) : file.toString()).toBe(expected);
      expect(JSON.stringify((await user.get(`/generation/jobs/${id}`)).body)).not.toContain(expected);
    });

    it('seeds a database again and again, even with the same seed', async () => {
      const { schema } = await createShop(user);
      const connectionId = await saveConnection();
      await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId }).expect(201);
      for (let i = 0; i < 3; i++) {
        const job = await finish((await start({ schemaId: schema.id, batchSize: 4, seed: 5, exportFormat: 'DIRECT_SEED', connectionId })).id);
        expect(job).toMatchObject({ status: 'completed', errorInfo: null });
      }
      expect(await queryTarget('SELECT 1 FROM orders JOIN users ON users.id = orders.user_id')).toHaveLength(12);
      expect(await queryTarget('SELECT DISTINCT email FROM users')).toHaveLength(12);
      expect(await queryTarget('SELECT * FROM everything')).toHaveLength(12);
    });

    it('fails, and writes nothing, when the tables are not there', async () => {
      const { schema } = await createShop(user);
      const job = await finish((await start({ schemaId: schema.id, exportFormat: 'DIRECT_SEED', connectionId: await saveConnection() })).id);
      expect(job).toMatchObject({ status: 'failed', exportInfo: null, errorInfo: { message: expect.stringContaining('does not exist') } });
      await user.get(`/generation/jobs/${job.id}/export`).expect(404);
    });

    it("fails on a connection that is not the user's", async () => {
      const other = await t.newUser();
      const theirs = (await other.post('/connections', targetConnection()).expect(201)).body.data.id;
      const { schema } = await createShop(user);
      const job = await finish((await start({ schemaId: schema.id, exportFormat: 'DIRECT_SEED', connectionId: theirs })).id);
      expect(job).toMatchObject({ status: 'failed', errorInfo: { message: 'Connection not found' } });
    });

    it('lists newest first and keeps jobs of a deleted schema', async () => {
      const { schema } = await createShop(user);
      const first = await finish((await start({ schemaId: schema.id })).id);
      const second = await finish((await start({ schemaId: schema.id })).id);
      await user.delete(`/schemas/${schema.id}`).expect(200);
      const { body } = await user.get('/generation/jobs').expect(200);
      expect(body.data.map((j: GenerationJob) => j.id)).toEqual([second.id, first.id]);
      expect(body.data[0]).toMatchObject({ schemaId: null, schemaName: 'shop' });
      expect((await user.get('/generation/jobs?limit=1&offset=1')).body.data).toHaveLength(1);
    });

    describe('cancelling', () => {
      it('leaves a finished job as it is', async () => {
        const { schema } = await createShop(user);
        const { id } = await finish((await start({ schemaId: schema.id })).id);
        expect((await user.delete(`/generation/jobs/${id}`).expect(200)).body.data).toEqual({ id, status: 'completed' });
      });

      /** A job row that was never queued, so nothing races with the test. */
      async function unqueued(status: string) {
        const { schema } = await createShop(user);
        const config = { schemaId: schema.id, tableRowCounts: {}, seed: 1, batchSize: 1, locale: 'en', exportFormat: 'SQL' };
        const { rows } = await t.app.get(DrizzleService).db.execute(
          `INSERT INTO generation_jobs (user_id, schema_id, schema_name, status, config)
           VALUES ('${user.session.user.id}', '${schema.id}', 'shop', '${status}', '${JSON.stringify(config)}') RETURNING id`,
        );
        return { jobId: rows[0].id as string, userId: user.session.user.id, config, schemaName: 'shop' };
      }

      it.each(['pending', 'running'])('cancels a %s job', async (status) => {
        const { jobId } = await unqueued(status);
        expect((await user.delete(`/generation/jobs/${jobId}`).expect(200)).body.data).toEqual({ id: jobId, status: 'cancelled' });
        expect(await finish(jobId)).toMatchObject({ status: 'cancelled', completedAt: expect.any(String) });
      });

      it.each(['pending', 'running', 'completed'])('deletes a %s job, and the worker leaves it alone', async (status) => {
        const data = await unqueued(status);
        await user.delete(`/generation/jobs/${data.jobId}/record`).expect(200);
        await user.get(`/generation/jobs/${data.jobId}`).expect(404);
        await t.app.get(GenerationProcessor).process({ data } as unknown as Job<GenerationJobData>);
        expect((await user.get('/generation/jobs')).body.meta.total).toBe(0);
        await user.delete(`/generation/jobs/${data.jobId}/record`).expect(404);
      });

      // Only a waiting job is taken off the queue; the worker never checks
      it('a job the worker already holds stays cancelled', async () => {
        const data = await unqueued('running');
        await user.delete(`/generation/jobs/${data.jobId}`).expect(200);
        await t.app.get(GenerationProcessor).process({ data } as unknown as Job<GenerationJobData>);
        expect((await finish(data.jobId)).status).toBe('cancelled');
      });
    });
  });

  describe('live progress', () => {
    // socket.io-client is a dependency of the web app only, so this speaks the
    // protocol: Engine.IO "4" (message) + Socket.IO "0" connect, "2" event, "4" error
    function open(auth: object) {
      const { port } = t.app.getHttpServer().address() as AddressInfo;
      const socket = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
      const received: string[] = [];
      socket.onmessage = ({ data }) => {
        if (data.startsWith('0')) socket.send(`40/generation,${JSON.stringify(auth)}`);
        else if (data === '2') socket.send('3');
        else received.push(data);
      };
      const until = async (part: string) => {
        // 20 seconds: a busy CI machine takes a while to make 30,000 rows
        for (let i = 0; i < 800; i++) {
          const hit = received.find((m) => m.includes(part));
          if (hit) return hit;
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        throw new Error(`No "${part}" in ${JSON.stringify(received)}`);
      };
      const emit = (event: string, body: unknown) => socket.send(`42/generation,${JSON.stringify([event, body])}`);
      return { until, emit, received, close: () => socket.close() };
    }

    it('tells someone who comes late how the job ended', async () => {
      const { schema } = await createShop(user);
      const job = await finish((await start({ schemaId: schema.id, batchSize: 2 })).id);
      const socket = open({ token: user.session.token });
      await socket.until('40/generation');
      socket.emit('subscribe', job.id);
      expect(await socket.until('completed')).toContain(`"rowsGenerated":${job.rowsGenerated}`);
      socket.close();
    });

    it.each([[{}, 'No authentication token'], [{ token: 'bad' }, 'Invalid or expired token']])('refuses %j', async (auth, message) => {
      const socket = open(auth);
      expect(await socket.until('44/generation')).toContain(message);
      socket.close();
    });

    it("streams the owner's job and refuses it to others", async () => {
      const { schema } = await createShop(user);
      const stranger = await t.newUser();
      const [mine, theirs] = [open({ token: user.session.token }), open({ token: stranger.session.token })];
      await Promise.all([mine.until('40/generation'), theirs.until('40/generation')]);

      const job = await start({ schemaId: schema.id, batchSize: 10_000 });
      mine.emit('subscribe', job.id);
      theirs.emit('subscribe', job.id);
      expect(await mine.until('"subscribed"')).toContain(job.id);
      expect(await theirs.until('"error"')).toContain('Job not found');
      expect(await mine.until('"completed"')).toContain('"rowsGenerated":30000');
      expect(theirs.received.join()).not.toMatch(/progress|completed/);
      mine.close();
      theirs.close();
    });
  });

  describe('migration', () => {
    it.each(['postgresql', 'mysql'])('previews %s without a job', async (dialect) => {
      const { schema } = await createShop(user);
      const { body } = await user.post('/migration/preview', { schemaId: schema.id, dialect, mode: 'replace' }).expect(200);
      expect(body.data.tables).toHaveLength(3);
      for (const table of body.data.tables) expect(body.data.fullSql).toContain(table.sql);
      expect(body.data.fullSql).toContain(dialect === 'mysql' ? 'CREATE TABLE `users`' : 'CREATE TABLE "users"');
      expect((await user.get('/migration/jobs')).body.meta.total).toBe(0);
    });

    it('stores a SQL file to download', async () => {
      const { schema } = await createShop(user);
      const { body } = await user.post('/migration/jobs', { schemaId: schema.id, format: 'SQL_FILE', dialect: 'mysql' }).expect(201);
      const job = body.data;
      expect(job).toMatchObject({ status: 'completed', tablesApplied: 3, config: { dialect: 'mysql', mode: 'safe' } });
      expect(job.exportInfo).not.toHaveProperty('sql');
      for (const path of ['/migration/jobs', `/migration/jobs/${job.id}`]) {
        expect(JSON.stringify((await user.get(path).expect(200)).body)).not.toContain('CREATE TABLE');
      }
      const file = await user.get(`/migration/jobs/${job.id}/download`).buffer(true).parse(readText).expect(200);
      expect(file.body).toContain('CREATE TABLE IF NOT EXISTS `users`');
      expect(Buffer.byteLength(file.body as string)).toBe(job.exportInfo.fileSizeBytes);
    });

    it('applies every column type and the foreign keys to PostgreSQL', async () => {
      const { schema } = await createShop(user);
      const connectionId = await saveConnection();
      await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId }).expect(201);
      const columns = await queryTarget("SELECT 1 FROM information_schema.columns WHERE table_name = 'everything'");
      expect(columns).toHaveLength(12);
      await expect(queryTarget("INSERT INTO orders (user_id) VALUES (gen_random_uuid())")).rejects.toThrow(/foreign key/);
    });

    it('replace rebuilds the tables', async () => {
      const { schema } = await createShop(user);
      const body = { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId: await saveConnection(), mode: 'replace' };
      await user.post('/migration/jobs', body).expect(201);
      await queryTarget("INSERT INTO users (email) VALUES ('a@example.com')");
      await user.post('/migration/jobs', body).expect(201);
      expect(await queryTarget('SELECT * FROM users')).toEqual([]);
    });

    // CREATE TABLE has IF NOT EXISTS, ADD CONSTRAINT has nothing like it
    it('safe mode can run twice when there are foreign keys', async () => {
      const { schema } = await createShop(user);
      const body = { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId: await saveConnection() };
      await user.post('/migration/jobs', body).expect(201);
      await user.post('/migration/jobs', body).expect(201);
    });

    it('records a failed run', async () => {
      const { schema } = await createShop(user);
      const connectionId = await saveConnection({ password: 'wrong' });
      await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId }).expect(500);
      const [job] = (await user.get('/migration/jobs')).body.data;
      expect(job).toMatchObject({ status: 'failed', errorInfo: { message: expect.stringContaining('password') }, exportInfo: null });
      await user.get(`/migration/jobs/${job.id}/download`).expect(404);
    });

    it('answers 404 for what does not exist', async () => {
      const { schema } = await createShop(user);
      await user.post('/migration/preview', { schemaId: MISSING_ID }).expect(404);
      await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId: MISSING_ID }).expect(404);
      await user.get(`/migration/jobs/${MISSING_ID}`).expect(404);
      await user.get(`/migration/jobs/${MISSING_ID}/download`).expect(404);
    });
  });
});

/** supertest has no parser for application/sql. */
function readText(res: unknown, done: (err: Error | null, body: string) => void): void {
  const stream = res as NodeJS.ReadableStream;
  let text = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => (text += chunk));
  stream.on('end', () => done(null, text));
}

function readBytes(res: unknown, done: (err: Error | null, body: Buffer) => void): void {
  const chunks: Buffer[] = [];
  (res as NodeJS.ReadableStream).on('data', (chunk: Buffer) => chunks.push(chunk)).on('end', () => done(null, Buffer.concat(chunks)));
}
