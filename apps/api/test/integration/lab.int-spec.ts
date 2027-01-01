import { Client } from 'pg';
import { buildSample, type LabRun, type LiveReport, type QueriesReport, type RehearsalReport, type SampleDesign, type Schema, type StartLabRunRequest, type TenantsReport } from '@relatrix/contracts';
import { SandboxService, type Sandbox } from '../../src/integrations/sandbox/sandbox.service';
import { startApp, type TestApp, type TestUser } from './support/app';
import { mysqlConnection, mysqlUrl, queryMysql, resetMysql } from './support/mysql';
import { queryTarget, resetTarget, targetConnection } from './support/target-db';

jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  resolvePublicAddress: async () => '127.0.0.1',
}));
jest.setTimeout(90_000);

let t: TestApp;
let user: TestUser;
let connectionId: string;
beforeAll(async () => {
  t = await startApp();
  user = await t.newUser();
  connectionId = (await user.post('/connections', targetConnection()).expect(201)).body.data.id;
});
afterAll(() => t.app.close());

const get = async (id: string): Promise<LabRun> => (await user.get(`/lab/runs/${id}`).expect(200)).body.data;
async function until(id: string, done: (run: LabRun) => boolean): Promise<LabRun> {
  for (let i = 0; i < 400; i++) {
    const run = await get(id);
    if (done(run)) return run;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('The run did not get there');
}
async function start(body: StartLabRunRequest): Promise<string> {
  const res = await user.post('/lab/runs', body);
  expect([res.status, res.body.error]).toEqual([201, undefined]);
  return res.body.data.id;
}
async function runToEnd<R>(body: StartLabRunRequest): Promise<R> {
  const run = await until(await start(body), (r) => !['pending', 'running'].includes(r.status));
  expect([run.status, run.error]).toEqual(['completed', null]);
  return run.report as R;
}
async function fail(body: StartLabRunRequest): Promise<string> {
  const run = await until(await start(body), (r) => !['pending', 'running'].includes(r.status));
  expect(run.status).toBe('failed');
  return run.error!;
}
const create = async (sample: SampleDesign): Promise<Schema> => (await user.post('/schemas', { name: sample, design: buildSample(sample) }).expect(201)).body.data;
const tableOf = (s: Schema, name: string) => s.tables.find((x) => x.name === name)!;
const columnOf = (s: Schema, path: string) => tableOf(s, path.split('.')[0]).columns.find((c) => c.name === path.split('.')[1])!;

describe('the sandbox', () => {
  const sandbox = new SandboxService();
  async function left(name: string): Promise<unknown[]> {
    const client = new Client({ connectionString: process.env.SANDBOX_DATABASE_URL });
    await client.connect();
    const { rows } = await client.query('SELECT datname FROM pg_database WHERE datname LIKE $1 UNION ALL SELECT rolname FROM pg_roles WHERE rolname LIKE $1', [`${name}%`]);
    await client.end();
    return rows;
  }

  it('drops the database and its roles, however the work ends', async () => {
    const names: string[] = [];
    const work = (then: () => Promise<unknown>) => async (s: Sandbox) => {
      names.push(s.name);
      await (await s.owner()).query('CREATE TABLE t (id int)');
      expect(await left(s.name)).toHaveLength(3);
      return then();
    };
    await sandbox.use(60_000, work(async () => 'fine'));
    await expect(sandbox.use(60_000, work(() => Promise.reject(new Error('boom'))))).rejects.toThrow('boom');
    await expect(sandbox.use(1_000, async (s) => {
      names.push(s.name);
      await (await s.owner()).query('SELECT pg_sleep(60)');
    })).rejects.toThrow('longer than');
    for (const name of names) expect(await left(name)).toEqual([]);
  });

  it('keeps whoever is in it from everything else on the server', async () => {
    await sandbox.use(60_000, async (s) => {
      const owner = await s.owner();
      const { rows: [who] } = await owner.query('SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = current_user');
      expect(Object.values(who)).toEqual([false, false, false, false]);
      for (const db of ['postgres', 'template1']) {
        const { rows } = await owner.query('SELECT has_database_privilege($1, $2) AS can', [db, 'CONNECT']);
        expect(rows).toEqual([{ can: false }]);
      }
      for (const sql of ["COPY (SELECT 1) TO PROGRAM 'id'", "SELECT pg_read_file('postgresql.conf')", 'CREATE EXTENSION dblink', 'SET ROLE postgres']) {
        await expect(owner.query(sql)).rejects.toThrow(/permission denied|must be/);
      }
    });
  });
});

describe('rehearsals', () => {
  it('rehearses for a real database: time, locks, bad rows, a safer way and the way back', async () => {
    await resetTarget();
    const schema = await create('shop');
    await user.post('/migration/jobs', { schemaId: schema.id, connectionId, format: 'DIRECT_APPLY' }).expect(201);
    await queryTarget(`INSERT INTO customers (full_name, email, city) SELECT 'n', 'e' || i, CASE WHEN i > 3 THEN 'Rome' END FROM generate_series(1, 2000) i;
      INSERT INTO products (product_name, sku, price) VALUES ('p', 's', 1)`);

    Object.assign(columnOf(schema, 'customers.city'), { isNullable: false });
    Object.assign(columnOf(schema, 'customers.full_name'), { name: 'name', isUnique: true });
    Object.assign(columnOf(schema, 'products.stock'), { dataType: 'BIGINT' });
    tableOf(schema, 'orders').columns = tableOf(schema, 'orders').columns.filter((c) => c.name !== 'shipping');
    await user.put(`/schemas/${schema.id}`, schema).expect(200);
    const report = await runToEnd<RehearsalReport>({ kind: 'rehearsal', schemaId: schema.id, connectionId });

    expect(report.tables.find((x) => x.name === 'customers')).toMatchObject({ rows: 2000, realRows: 2000 });
    expect(report.badRows).toMatchObject([
      { table: 'customers', column: 'city', rule: 'is required', count: 3 },
      { table: 'customers', column: 'full_name', rule: 'is unique', count: 1 },
    ]);
    const rename = report.direct.statements.find((s) => /RENAME/.test(s.sql))!;
    expect(rename.blocks).toEqual([{ table: 'customers', what: 'reads and writes' }]);
    expect(report.safer!.statements.some((s) => /CONCURRENTLY/.test(s.sql))).toBe(true);
    expect(report.advice[0]).toContain('products.stock');
    expect(report.back!.statements.length).toBeGreaterThan(3);
    expect(report.back!.warnings.join()).toContain('orders: Drop shipping');
    // Nothing happened to the real one
    expect(await queryTarget("SELECT 1 FROM information_schema.columns WHERE table_name = 'orders' AND column_name = 'shipping'")).toHaveLength(1);
  });

  it('starts from a version, at a size of choice, and every statement works', async () => {
    const schema = await create('saas');
    const versionId = (await user.post(`/schemas/${schema.id}/versions`, { label: 'v' }).expect(201)).body.data.id;
    expect(await fail({ kind: 'rehearsal', schemaId: schema.id, versionId })).toContain('nothing to rehearse');
    tableOf(schema, 'members').columns.push({ ...columnOf(schema, 'members.role'), id: crypto.randomUUID(), name: 'invited_by', dataType: 'UUID', isNullable: true, isForeignKey: true, fakerProvider: null });
    schema.relationships.push({ ...schema.relationships[0], id: crypto.randomUUID(), sourceTableId: tableOf(schema, 'members').id, sourceColumnId: columnOf(schema, 'members.invited_by').id, targetTableId: tableOf(schema, 'members').id, targetColumnId: columnOf(schema, 'members.id').id });
    Object.assign(columnOf(schema, 'invoices.paid_at'), { dataType: 'DATE' });
    await user.put(`/schemas/${schema.id}`, schema).expect(200);
    const report = await runToEnd<RehearsalReport>({ kind: 'rehearsal', schemaId: schema.id, versionId, rows: 20_000 });
    for (const run of [report.direct, report.safer!, report.back!]) expect(run.statements.filter((s) => s.error)).toEqual([]);
    expect(report.tables.find((x) => x.name === 'members')!.rows).toBeGreaterThanOrEqual(20_000);
    expect(report.safer!.statements.map((s) => s.sql).join()).toMatch(/NOT VALID.*VALIDATE CONSTRAINT/s);
    const rewrite = report.direct.statements.find((s) => / TYPE DATE/.test(s.sql))!;
    expect(rewrite.blocks).toContainEqual({ table: 'invoices', what: 'reads and writes' });
  });
});

describe('query tests', () => {
  it('measures at three sizes, and finds the index that helps', async () => {
    const schema = await create('shop');
    const report = await runToEnd<QueriesReport>({
      kind: 'queries', schemaId: schema.id, rows: 1_000,
      queries: ["SELECT * FROM customers WHERE full_name = 'Nobody Here'", 'SELECT * FROM orders WHERE id = 5;', 'SELECT * FROM orders ORDER BY placed_at DESC LIMIT 10', 'DELETE FROM payments', 'SELEC 1', 'SELECT 1; SELECT 2', 'SELECT * FROM orders WHERE id = $1'],
    });
    expect(report.sizes.map((s) => s.scale)).toEqual([1, 10, 100]);
    expect(report.sizes[2].rows).toBe(report.sizes[0].rows * 100);
    const [byName, byId, latest, remove, typo, two, value] = report.queries;
    for (const q of [byName, byId, latest]) expect(q.points).toHaveLength(3);
    expect(byName.fullScans).toEqual(['customers']);
    expect(byId.fullScans).toEqual([]);
    expect(remove.error).toBe('Only queries that read can be tested.');
    expect(typo.error).toContain('syntax error');
    expect(two.error).toBe('Write one query in each box.');
    expect(value.error).toContain('$1');
    expect(report.indexes.length).toBeGreaterThan(0);
    for (const i of report.indexes) for (const h of i.helps) expect(h.afterMs).toBeLessThan(h.beforeMs!);
    expect(report.slowTableIds).toContain(tableOf(schema, 'orders').id);
  });

  it('cannot be used to get at anything else', async () => {
    const schema = await create('shop');
    const report = await runToEnd<QueriesReport>({
      kind: 'queries', schemaId: schema.id, rows: 100,
      queries: ["SELECT pg_read_file('/etc/passwd')", 'SELECT rolpassword FROM pg_authid', "SELECT set_config('session_replication_role', 'replica', false)", "SELECT lo_import('/etc/passwd')"],
    });
    expect(report.queries.map((q) => !!q.error)).toEqual([true, true, true, true]);
  });
});

describe('tenant checks', () => {
  const POLICIES = `
    ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
    CREATE POLICY w ON workspaces USING (id = current_setting('app.tenant_id')::uuid);
    ALTER TABLE members ENABLE ROW LEVEL SECURITY;
    CREATE POLICY m_read ON members FOR SELECT USING (workspace_id = current_setting('app.tenant_id')::uuid);
    CREATE POLICY m_write ON members FOR INSERT WITH CHECK (true);`;

  it('finds each leak, and rules that close them', async () => {
    const schema = await create('saas');
    const report = await runToEnd<TenantsReport>({ kind: 'tenants', schemaId: schema.id, tenantTableId: tableOf(schema, 'workspaces').id, policies: POLICIES });
    const by = Object.fromEntries(report.tables.map((x) => [x.name, x]));
    expect(by.workspaces).toMatchObject({ leaks: [], fix: null, ownRowsVisible: true });
    expect(by.members).toMatchObject({ leaks: ['add'], path: 'members → workspaces' });
    expect(by.subscriptions.leaks).toEqual(['read', 'add', 'change', 'delete', 'give away']);
    expect(by.invoice_lines).toMatchObject({ path: 'invoice_lines → invoices → subscriptions → workspaces' });
    expect(by.invoice_lines.leaks).toContain('read');
    expect(by.plans).toMatchObject({ path: null, leaks: [] });
    expect(report.notes.join()).toContain('plans has no link');
    expect(report.fixesWork).toBe(true);
  });

  it('reads the policies of a database, in the style of Supabase', async () => {
    await resetTarget();
    const schema = await create('saas');
    await user.post('/migration/jobs', { schemaId: schema.id, connectionId, format: 'DIRECT_APPLY' }).expect(201);
    await queryTarget(`CREATE SCHEMA IF NOT EXISTS auth; CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid';
      ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY; CREATE POLICY own ON workspaces USING (id = auth.uid());
      ALTER TABLE members ENABLE ROW LEVEL SECURITY; CREATE POLICY own ON members USING (workspace_id = auth.uid());
      ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;`);
    const report = await runToEnd<TenantsReport>({ kind: 'tenants', schemaId: schema.id, tenantTableId: tableOf(schema, 'workspaces').id, identity: 'supabase', connectionId });
    const by = Object.fromEntries(report.tables.map((x) => [x.name, x]));
    expect(by.members.leaks).toEqual([]);
    // Switched on without a rule: nobody gets in, its owner included
    expect(by.subscriptions).toMatchObject({ leaks: [], ownRowsVisible: false, fix: expect.stringContaining('auth.uid()') });
    expect(by.invoices.leaks).toContain('delete');
    expect(report.fixesWork).toBe(true);
  });

  it('says what is wrong with the SQL, and gives it no way out', async () => {
    const schema = await create('saas');
    const base = { kind: 'tenants' as const, schemaId: schema.id, tenantTableId: tableOf(schema, 'workspaces').id };
    expect(await fail({ ...base, policies: 'CREATE POLICY x ON nothing USING (true)' })).toContain('"nothing" does not exist');
    expect(await fail({ ...base, policies: "COPY members FROM PROGRAM 'id'" })).toMatch(/permission denied|must be/);
    expect(await fail({ ...base, policies: 'CREATE ROLE evil SUPERUSER' })).toContain('permission denied');
    expect(await fail({ ...base, policies: 'SET ROLE postgres' })).toContain('permission denied');
  });
});

const TARGETS = [
  { dialect: 'postgresql', connection: targetConnection, query: queryTarget, reset: resetTarget },
  ...(mysqlUrl() ? [{ dialect: 'mysql', connection: mysqlConnection, query: queryMysql, reset: resetMysql }] : []),
];
describe.each(TARGETS)('live runs in $dialect', ({ connection, query, reset }) => {
  it('lives, stops when told, is taken back, and tells the same story again', async () => {
    await reset();
    const id = (await user.post('/connections', { ...connection(), name: 'live' }).expect(201)).body.data.id;
    const schema = await create('shop');
    await user.post('/migration/jobs', { schemaId: schema.id, connectionId: id, format: 'DIRECT_APPLY' }).expect(201);
    await query("INSERT INTO customers (full_name, email) VALUES ('Real', 'real@example.com')");
    const config = { kind: 'live' as const, schemaId: schema.id, connectionId: id, minutes: 2, speed: 3600 as const, rowsPerMinute: 600, rhythm: 'steady' as const, seed: 5 };

    const run = await start(config);
    expect((await user.post('/lab/runs', config).expect(409)).body.error.message).toContain('still going');
    const going = await until(run, (r) => ((r.report as LiveReport | null)?.updated ?? 0) > 0);
    expect(going.report).toMatchObject({ refused: 0, firstError: null });
    expect((await query('SELECT 1 FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.placed_at < c.created_at'))).toEqual([]);
    expect((await query("SELECT 1 FROM orders WHERE (status = 'shipped') <> (shipped_at IS NOT NULL AND delivered_at IS NULL)"))).toEqual([]);
    expect((await query('SELECT 1 FROM orders')).length).toBeGreaterThan(0);

    expect((await user.post(`/lab/runs/${run}/stop`).expect(200)).body.data.status).toBe('cancelled');
    const first = (await query('SELECT id, email FROM customers')).map((r) => JSON.stringify(r));
    let taken = await user.post(`/lab/runs/${run}/rewind`);
    for (let i = 0; i < 20 && taken.status === 409; i++) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      taken = await user.post(`/lab/runs/${run}/rewind`);
    }
    expect([taken.status, taken.body.data?.report?.rewound]).toEqual([200, true]);
    expect(await query('SELECT full_name FROM customers')).toEqual([{ full_name: 'Real' }]);
    for (const x of ['orders', 'order_items', 'payments', 'products']) expect(await query(`SELECT 1 FROM ${x}`)).toEqual([]);

    const again = await start(config);
    await until(again, (r) => ((r.report as LiveReport | null)?.inserted ?? 0) > 20);
    await user.post(`/lab/runs/${again}/stop`).expect(200);
    const replayed = (await query('SELECT id, email FROM customers')).map((r) => JSON.stringify(r));
    expect(first.length).toBeGreaterThan(5);
    expect(replayed.filter((r) => first.includes(r)).length).toBe(Math.min(first.length, replayed.length));

    const other = await t.newUser();
    await other.get(`/lab/runs/${run}`).expect(404);
    await other.post(`/lab/runs/${run}/stop`).expect(404);
    await other.post(`/lab/runs/${run}/rewind`).expect(404);
    await other.post('/lab/runs', config).expect(403);
  });

  it('says to create the tables first', async () => {
    await reset();
    const id = (await user.post('/connections', { ...connection(), name: 'empty' }).expect(201)).body.data.id;
    const schema = await create('shop');
    expect(await fail({ kind: 'live', schemaId: schema.id, connectionId: id })).toContain('Create the tables first');
  });
});
