import { nextIp, startApp, MISSING_ID, type Method, type TestApp, type TestUser } from './support/app';
import { createShop } from './support/shop-schema';
import { targetConnection } from './support/target-db';

// Every route that needs a session. Add new endpoints here.
const S = `/schemas/${MISSING_ID}`;
const ROUTES: Array<[Method, string]> = [
  ['post', '/auth/sign-out'], ['get', '/auth/me'], ['patch', '/auth/me'], ['post', '/auth/change-password'], ['post', '/auth/confirm-email/resend'], ['post', '/account/delete'],
  ['get', '/schemas'], ['post', '/schemas'], ['get', S], ['patch', S], ['put', S], ['delete', S], ['post', `${S}/validate`], ['get', `${S}/code`],
  ['post', '/schemas/import'], ['get', `${S}/versions`], ['post', `${S}/versions`], ['post', `${S}/versions/${MISSING_ID}/restore`],
  ['post', `${S}/tables`], ['patch', `${S}/tables/${MISSING_ID}`], ['delete', `${S}/tables/${MISSING_ID}`],
  ['post', `${S}/columns`], ['patch', `${S}/columns/${MISSING_ID}`], ['delete', `${S}/columns/${MISSING_ID}`],
  ['post', `${S}/relationships`], ['patch', `${S}/relationships/${MISSING_ID}`], ['delete', `${S}/relationships/${MISSING_ID}`],
  ['get', '/connections'], ['post', '/connections'], ['post', '/connections/probe'],
  ['patch', `/connections/${MISSING_ID}`], ['delete', `/connections/${MISSING_ID}`],
  ['post', `/connections/${MISSING_ID}/execute`], ['get', `/connections/${MISSING_ID}/credentials`],
  ['post', `/connections/${MISSING_ID}/test`],
  ['post', '/generation/estimate'], ['post', '/generation/start'], ['get', '/generation/jobs'],
  ['get', `/generation/jobs/${MISSING_ID}`], ['delete', `/generation/jobs/${MISSING_ID}`], ['delete', `/generation/jobs/${MISSING_ID}/record`], ['get', `/generation/jobs/${MISSING_ID}/export`],
  ['get', `/generation/jobs/${MISSING_ID}/report`],
  ['get', '/integrations'], ['put', '/integrations/ai'], ['put', '/integrations/sandbox'], ['put', '/integrations/email'], ['put', '/integrations/errors'], ['post', '/integrations/errors/reports'], ['delete', `/integrations/${MISSING_ID}`],
  ['post', '/assistant/draft'], ['post', '/assistant/suggest'],
  ['get', '/access-keys'], ['post', '/access-keys'], ['get', '/access-keys/log'], ['delete', `/access-keys/${MISSING_ID}`],
  ['get', `${S}/proposals`], ['post', `/proposals/${MISSING_ID}/decision`],
  ['get', '/lab'], ['post', '/lab/runs'], ['get', '/lab/runs'], ['get', `/lab/runs/${MISSING_ID}`],
  ['post', `/lab/runs/${MISSING_ID}/stop`], ['post', `/lab/runs/${MISSING_ID}/rewind`],
  ['post', '/recipes'], ['post', '/recipes/files'], ['get', `/recipes/${MISSING_ID}`], ['post', `/recipes/${MISSING_ID}/copy`], ['delete', `/recipes/${MISSING_ID}`],
  ['post', '/migration/preview'], ['post', '/migration/compare'], ['post', '/migration/update'], ['post', '/migration/jobs'], ['get', '/migration/jobs'],
  ['get', `/migration/jobs/${MISSING_ID}`], ['get', `/migration/jobs/${MISSING_ID}/download`],
];

describe('access control', () => {
  let t: TestApp;
  let owner: TestUser;
  let stranger: TestUser;

  beforeAll(async () => {
    t = await startApp();
    owner = await t.newUser();
    stranger = await t.newUser();
  });
  afterAll(() => t.app.close());

  it('the list above has every protected route', () => {
    const { stack } = t.app.getHttpAdapter().getInstance().router as {
      stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }>;
    };
    const open = ['sign-up', 'sign-in', 'forgot-password', 'reset-password', 'confirm-email', 'refresh'].map((r) => `post /api/auth/${r}`);
    const served = stack.flatMap(({ route }) =>
      // Nest mounts its middleware on /api and /api/{*path}. /api/mcp takes access keys: mcp.int-spec.ts
      route && !/^\/api(\/\{\*path\})?$/.test(route.path) && route.path !== '/api/mcp' ? Object.keys(route.methods).map((m) => `${m} ${route.path.replace(/:\w+/g, ':id')}`)
        : [],
    );
    const listed = ROUTES.map(([m, path]) => `${m} /api${path.split(MISSING_ID).join(':id')}`);
    expect(served.sort()).toEqual([...listed, ...open, 'get /api/health'].sort());
  });

  it.each(ROUTES)('%s %s needs a session', async (method, path) => {
    const none = await t.call(method, path).expect(401);
    expect(none.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    await t.call(method, path, { token: 'not.a.token' }).expect(401);
    await t.call(method, path, { token: owner.session.refreshToken }).expect(401);
  });

  it('health is public', async () => {
    const { body } = await t.call('get', '/health').expect(200);
    expect(body.data).toMatchObject({ status: 'ok', checks: { database: { status: 'ok' }, redis: { status: 'ok' } } });
  });

  it('answers 404 in the envelope for an unknown route', async () => {
    const { body } = await t.call('get', '/nope').expect(404);
    expect(body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });

  it("keeps a stranger out of someone's schema", async () => {
    const { schema, id, body } = await createShop(owner);
    const base = `/schemas/${schema.id}`;
    const column = { tableId: id.users, name: 'x' };
    const version = (await owner.post(`${base}/versions`, { label: 'mine' }).expect(201)).body.data.id;
    const connectionId = (await stranger.post('/connections', targetConnection()).expect(201)).body.data.id;
    const { id: _id, ...relationship } = body.relationships[0];
    const attempts: Array<[Method, string, object?]> = [
      ['get', base], ['patch', base, { name: 'mine' }], ['put', base, body], ['delete', base], ['post', `${base}/validate`],
      ['post', `${base}/tables`, { name: 'x' }], ['patch', `${base}/tables/${id.users}`, { name: 'x' }], ['delete', `${base}/tables/${id.users}`],
      ['post', `${base}/columns`, column], ['patch', `${base}/columns/${id.email}`, { name: 'x' }], ['delete', `${base}/columns/${id.email}`],
      ['post', `${base}/relationships`, relationship], ['patch', `${base}/relationships/${id.relationship}`, { onDelete: 'RESTRICT' }],
      ['delete', `${base}/relationships/${id.relationship}`],
      ['post', '/generation/estimate', { schemaId: schema.id }], ['post', '/generation/start', { schemaId: schema.id }],
      ['post', '/migration/preview', { schemaId: schema.id }], ['post', '/assistant/suggest', { schemaId: schema.id }],
      ['get', `${base}/proposals`], ['get', `${base}/versions`], ['post', `${base}/versions`, { label: 'x' }], ['post', `${base}/versions/${version}/restore`],
      ['post', '/migration/compare', { schemaId: schema.id, versionId: version }],
      ['post', '/migration/compare', { schemaId: schema.id, connectionId }],
      ['post', '/migration/update', { schemaId: schema.id, connectionId, fingerprint: 'x' }],
      ['post', '/migration/jobs', { schemaId: schema.id, format: 'SQL_FILE', dialect: 'mysql' }],
    ];
    for (const [method, path, payload] of attempts) {
      const res = await stranger[method](path, payload);
      expect([method, path, res.status]).toEqual([method, path, 403]);
    }
    await stranger.delete(`/connections/${connectionId}`).expect(200);
    expect((await owner.get(base)).body.data).toEqual(schema);
    expect((await stranger.get('/schemas')).body.data).toEqual([]);
  });

  it("keeps a stranger out of someone's connection", async () => {
    const { body } = await owner.post('/connections', targetConnection()).expect(201);
    const base = `/connections/${body.data.id}`;
    await stranger.patch(base, { name: 'mine' }).expect(403);
    await stranger.post(`${base}/execute`, { sql: 'SELECT 1' }).expect(403);
    await stranger.get(`${base}/credentials`).expect(403);
    await stranger.post(`${base}/test`).expect(403);
    await stranger.delete(base).expect(403);
    expect((await stranger.get('/connections')).body.data).toEqual([]);

    // Nor can it be the target of a job
    const { schema } = await createShop(stranger);
    for (const [path, payload] of [
      ['/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY' }], ['/migration/compare', { schemaId: schema.id }],
      ['/migration/update', { schemaId: schema.id, fingerprint: 'x' }], ['/schemas/import', { name: 'x' }],
    ] as const) {
      await stranger.post(path, { ...payload, connectionId: body.data.id }).expect(404);
    }
  });

  it("does not show someone's jobs", async () => {
    const { schema } = await createShop(owner);
    const migration = await owner.post('/migration/jobs', { schemaId: schema.id, format: 'SQL_FILE', dialect: 'mysql' }).expect(201);
    const generation = await owner.post('/generation/start', { schemaId: schema.id }).expect(201);
    for (const path of [`/migration/jobs/${migration.body.data.id}`, `/generation/jobs/${generation.body.data.id}`]) {
      await owner.get(path).expect(200);
      await stranger.get(path).expect(404);
    }
    await stranger.get(`/migration/jobs/${migration.body.data.id}/download`).expect(404);
    await stranger.get(`/generation/jobs/${generation.body.data.id}/export`).expect(404);
    await stranger.get(`/generation/jobs/${generation.body.data.id}/report`).expect(404);
    await stranger.delete(`/generation/jobs/${generation.body.data.id}`).expect(404);
    await stranger.delete(`/generation/jobs/${generation.body.data.id}/record`).expect(404);
    expect((await stranger.get('/generation/jobs')).body.meta.total).toBe(0);
    expect((await stranger.get('/migration/jobs')).body.meta.total).toBe(0);
  });
});

describe('rate limits', () => {
  let t: TestApp;
  let second: TestApp;
  beforeAll(async () => {
    [t, second] = [await startApp(), await startApp()];
  });
  afterAll(() => Promise.all([t.app.close(), second.app.close()]));

  it.each([
    ['/auth/sign-in', 5, { email: 'a@example.com', password: 'nope' }],
    ['/auth/forgot-password', 3, { email: 'a@example.com' }],
    ['/auth/reset-password', 5, { token: 'x', newPassword: 'long enough' }],
  ])('POST %s allows %i requests a minute per IP', async (path, limit, body) => {
    const from = (ip: string, app = t) => app.call('post', path, { ip, body });
    const [ip, other] = [nextIp(), nextIp()];
    for (let i = 0; i < limit; i++) expect((await from(ip)).status).not.toBe(429);
    const blocked = await from(ip).expect(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(blocked.headers['retry-after-auth'])).toBeGreaterThan(0);
    // A second server counts with the first
    await from(ip, second).expect(429);
    expect((await from(other)).status).not.toBe(429);
  });

  it('allows ten password reveals a minute', async () => {
    const { session } = await t.newUser();
    const ip = nextIp();
    const reveal = () => t.call('get', `/connections/${MISSING_ID}/credentials`, { token: session.token, ip });
    for (let i = 0; i < 10; i++) await reveal().expect(404);
    await reveal().expect(429);
  });
});
