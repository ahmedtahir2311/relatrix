import { randomUUID } from 'crypto';
import { buildSample, type Fact, type GenerationJob, type GenerationReport, type Recipe, type SampleDesign, type Schema } from '@relatrix/contracts';
import { startApp, type TestApp, type TestUser } from './support/app';
import { mysqlConnection, mysqlUrl, queryMysql, resetMysql } from './support/mysql';
import { queryTarget, resetTarget, targetConnection } from './support/target-db';

jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  resolvePublicAddress: async () => '127.0.0.1',
}));

const DATABASES = [
  { dialect: 'postgresql', connection: targetConnection, query: queryTarget, reset: resetTarget },
  ...(mysqlUrl() ? [{ dialect: 'mysql', connection: mysqlConnection, query: queryMysql, reset: resetMysql }] : []),
];

describe.each(DATABASES)('facts and difficult data in $dialect', ({ dialect, connection, query, reset }) => {
  let t: TestApp;
  let user: TestUser;
  let connectionId: string;
  beforeAll(async () => {
    t = await startApp();
    user = await t.newUser();
    connectionId = (await user.post('/connections', connection()).expect(201)).body.data.id;
  });
  afterAll(() => t.app.close());

  async function create(sample: SampleDesign) {
    await reset();
    const schema = (await user.post('/schemas', { name: sample, design: buildSample(sample) }).expect(201)).body.data as Schema;
    await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId }).expect(201);
    const id = (path: string): string => {
      const table = schema.tables.find((x) => x.name === path.split('.')[0])!;
      return path.includes('.') ? table.columns.find((c) => c.name === path.split('.')[1])!.id : table.id;
    };
    return { schema, id };
  }
  async function seed(schema: Schema, body: object): Promise<{ job: GenerationJob; report: GenerationReport }> {
    const { id } = (await user.post('/generation/start', { schemaId: schema.id, exportFormat: 'DIRECT_SEED', connectionId, seed: 3, ...body }).expect(201)).body.data;
    let job: GenerationJob;
    do {
      await new Promise((resolve) => setTimeout(resolve, 100));
      job = (await user.get(`/generation/jobs/${id}`).expect(200)).body.data;
    } while (['pending', 'running'].includes(job.status));
    expect(job).toMatchObject({ status: 'completed', errorInfo: null, hasReport: true });
    return { job, report: (await user.get(`/generation/jobs/${id}/report`).expect(200)).body.data };
  }
  const rowsFor = (schema: Schema, counts: Record<string, number>) => Object.fromEntries(schema.tables.map((x) => [x.id, counts[x.name] ?? 100]));

  const FACTS: Array<[string, SampleDesign, (id: (p: string) => string) => Fact[], Record<string, number>]> = [
    ['growth, best seller, share and a payment entered twice', 'shop', (id) => [
      { type: 'growth', tableId: id('orders'), amountColumnId: id('orders.total'), percent: 8, months: 12 },
      { type: 'top', linkColumnId: id('order_items.product_id'), percent: 30 },
      { type: 'share', tableId: id('orders'), columnId: id('orders.delivered_at'), percent: 70 },
      { type: 'duplicate', tableId: id('payments'), count: 3 },
    ], { orders: 300, order_items: 600, payments: 320 }],
    ['a burst of orders and a day without payments... in turn', 'shop', (id) => [{ type: 'burst', linkColumnId: id('orders.customer_id'), count: 15 }], { orders: 300 }],
    ['a missing day', 'shop', (id) => [{ type: 'missing_day', tableId: id('orders') }], { orders: 300 }],
    ['churn, growth by count, and UUID keys', 'saas', (id) => [
      { type: 'share', tableId: id('subscriptions'), columnId: id('subscriptions.cancelled_at'), percent: 5 },
      { type: 'growth', tableId: id('invoices'), amountColumnId: null, percent: 15, months: 6 },
      { type: 'top', linkColumnId: id('subscriptions.plan_id'), percent: 60 },
    ], { subscriptions: 200, invoices: 300 }],
    ['a missing day in a DATE column', 'school', (id) => [{ type: 'missing_day', tableId: id('teachers') }], { teachers: 90 }],
  ];
  it.each(FACTS)('the answer key is right: %s', async (_name, template, facts, counts) => {
    const { schema, id } = await create(template);
    const { report, job } = await seed(schema, { facts: facts(id), tableRowCounts: rowsFor(schema, counts) });
    expect(report.answers).toHaveLength(facts(id).length);
    for (const { sql, rows, question } of report.answers) {
      expect(rows.length).toBeGreaterThan(0);
      const found = (await query(sql)) as Array<Record<string, unknown>>;
      expect([question, found.map((r) => Object.values(r).map(String))]).toEqual([question, rows]);
    }
    let total = 0;
    for (const x of schema.tables) total += (await query(`SELECT 1 FROM ${x.name}`)).length;
    expect(job.rowsGenerated).toBe(total);
  });

  it.each<SampleDesign>(['shop', 'saas', 'clinic', 'school'])('takes difficult rows, and refuses broken ones: %s', async (template) => {
    const { schema } = await create(template);
    const { report } = await seed(schema, { difficult: 25, batchSize: 100 });
    expect(report.difficultTotal).toBeGreaterThan(50);
    expect(report.refusals.length).toBeGreaterThan(schema.tables.length);
    expect(report.refusals.filter((r) => !r.refused)).toEqual([]);
    for (const x of schema.tables) expect((await query(`SELECT 1 FROM ${x.name}`)).length).toBeGreaterThan(0);
  });

  it('finds a rule the database does not have', async () => {
    const { schema } = await create('shop');
    await query(`ALTER TABLE customers ${dialect === 'mysql' ? 'DROP INDEX' : 'DROP CONSTRAINT'} uq_customers_email`);
    const { report } = await seed(schema, { difficult: 5, batchSize: 50 });
    expect(report.refusals.filter((r) => !r.refused)).toMatchObject([{ table: 'customers', test: 'The same email twice' }]);
    expect(await query('SELECT 1 FROM customers')).toHaveLength(50);
  });

  it('leaves the counters right for the next row', async () => {
    const { schema } = await create('shop');
    await seed(schema, { difficult: 1, batchSize: 20 });
    await query("INSERT INTO customers (full_name, email) VALUES ('Next', 'next@example.com')");
    expect(await query("SELECT id FROM customers WHERE full_name = 'Next'")).toEqual([{ id: 21 }]);
  });
});

describe('recipes', () => {
  let t: TestApp;
  let owner: TestUser;
  let teammate: TestUser;
  let recipe: Recipe;
  beforeAll(async () => {
    t = await startApp();
    owner = await t.newUser();
    teammate = await t.newUser();
    const s = (await owner.post('/schemas', { name: 'shop', design: buildSample('shop') }).expect(201)).body.data as Schema;
    recipe = {
      relatrix: 1, version: s.version, design: s as never, rows: { customers: 10, products: 10, orders: 20, order_items: 30, payments: 20 },
      seed: 4, today: '2026-06-15', locale: 'en', realistic: true, difficult: 0,
      facts: [{ type: 'top', linkColumnId: s.tables.find((x) => x.name === 'order_items')!.columns.find((c) => c.name === 'product_id')!.id, percent: 50 }],
    };
  });
  afterAll(() => t.app.close());

  it('a teammate with the link gets a copy of their own, facts included', async () => {
    const shared = (await owner.post('/recipes', { recipe }).expect(201)).body.data;
    expect(shared).toMatchObject({ isMine: true, token: expect.stringMatching(/^[\w-]{32}$/) });
    expect(JSON.stringify(shared)).not.toContain(owner.session.user.id);
    expect((await teammate.get(`/recipes/${shared.token}`).expect(200)).body.data).toMatchObject({ isMine: false, recipe: { seed: 4 } });
    const { schema, recipe: own } = (await teammate.post(`/recipes/${shared.token}/copy`).expect(201)).body.data;
    expect(schema.tables).toHaveLength(5);
    expect(schema.tables[0].id).not.toBe(recipe.design.tables[0].id);
    await teammate.post('/generation/estimate', { schemaId: schema.id, batchSize: 30, facts: own.facts }).expect(200);
    await owner.get(`/schemas/${schema.id}`).expect(403);

    await teammate.delete(`/recipes/${shared.token}`).expect(404);
    await owner.delete(`/recipes/${shared.token}`).expect(200);
    await teammate.get(`/recipes/${shared.token}`).expect(404);
    await teammate.post(`/recipes/${shared.token}/copy`).expect(404);
  });

  it('writes files for Prisma and Drizzle, with a seed only for few rows', async () => {
    const files = async (extra: object, r: object = recipe) => (await owner.post('/recipes/files', { recipe: r, ...extra }).expect(200)).body.data;
    expect((await files({ format: 'prisma' })).map((f: { name: string }) => f.name)).toEqual(['prisma/schema.prisma', 'prisma/seed.ts']);
    expect((await files({ format: 'drizzle', dialect: 'mysql' }))[0].content).toContain('mysqlTable');
    expect(await files({ format: 'drizzle' }, { ...recipe, facts: [], rows: { ...recipe.rows, customers: 9_000 } })).toHaveLength(1);
  });

  it('refuses a recipe that is not one, and facts that cannot be', async () => {
    await owner.post('/recipes', { recipe: { ...recipe, relatrix: 2 } }).expect(400);
    const facts = [{ type: 'missing_day', tableId: randomUUID() }];
    expect((await owner.post('/recipes/files', { recipe: { ...recipe, facts }, format: 'prisma' }).expect(400)).body.error.message).toContain('no longer there');
    const s = (await owner.get('/schemas').expect(200)).body.data[0];
    expect((await owner.post('/generation/estimate', { schemaId: s.id, facts }).expect(400)).body.error.message).toContain('no longer there');
    await owner.post('/generation/estimate', { schemaId: s.id, facts, difficult: 5 }).expect(400);
  });
});
