import { SCHEMA_TEMPLATES, type GenerationJob, type Schema } from '@relatrix/contracts';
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

/** Each finds rows that break a rule, so each must come back empty. */
const BROKEN: Record<string, string[]> = {
  shop: [
    'SELECT 1 FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.placed_at < c.created_at',
    'SELECT 1 FROM orders WHERE shipped_at < placed_at OR delivered_at < shipped_at',
    'SELECT o.id FROM orders o LEFT JOIN order_items i ON i.order_id = o.id GROUP BY o.id, o.subtotal HAVING o.subtotal <> COALESCE(SUM(i.line_total), 0) OR COUNT(i.id) NOT BETWEEN 1 AND 8',
    'SELECT o.id FROM orders o LEFT JOIN payments p ON p.order_id = o.id GROUP BY o.id, o.total HAVING o.total <> COALESCE(SUM(p.amount), 0)',
    'SELECT 1 FROM orders WHERE total <> subtotal + tax + shipping',
    'SELECT 1 FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.unit_price <> p.price',
  ],
  saas: [
    'SELECT i.id FROM invoices i JOIN invoice_lines l ON l.invoice_id = i.id GROUP BY i.id, i.total HAVING i.total <> SUM(l.line_total)',
    'SELECT 1 FROM members m JOIN workspaces w ON w.id = m.workspace_id WHERE m.joined_at < w.created_at',
  ],
  clinic: ['SELECT 1 FROM appointments WHERE ended_at < started_at OR started_at < booked_at'],
  school: ['SELECT 1 FROM enrollments e JOIN students s ON s.id = e.student_id WHERE e.enrolled_at < s.registered_at'],
};

describe.each(DATABASES)('ready-made businesses in $dialect', ({ connection, query, reset }) => {
  let t: TestApp;
  let user: TestUser;
  let connectionId: string;
  beforeAll(async () => {
    t = await startApp();
    user = await t.newUser();
    connectionId = (await user.post('/connections', connection()).expect(201)).body.data.id;
  });
  afterAll(() => t.app.close());

  it.each(Object.keys(SCHEMA_TEMPLATES))('%s: takes every row, and they agree', async (template) => {
    await reset();
    const schema = (await user.post('/schemas', { name: template, template }).expect(201)).body.data as Schema;
    await user.post('/migration/jobs', { schemaId: schema.id, format: 'DIRECT_APPLY', connectionId }).expect(201);
    const request = { schemaId: schema.id, batchSize: 100, exportFormat: 'DIRECT_SEED', connectionId, seed: 11 };
    const estimate = (await user.post('/generation/estimate', request).expect(200)).body.data;
    const { id } = (await user.post('/generation/start', request).expect(201)).body.data;
    let job: GenerationJob;
    do {
      await new Promise((resolve) => setTimeout(resolve, 100));
      job = (await user.get(`/generation/jobs/${id}`).expect(200)).body.data;
    } while (['pending', 'running'].includes(job.status));
    expect(job).toMatchObject({ status: 'completed', errorInfo: null, config: { realistic: true }, rowsGenerated: estimate.totalRows });

    for (const table of schema.tables) {
      expect(await query(`SELECT 1 FROM ${table.name}`)).toHaveLength(estimate.perTable[table.id]);
    }
    for (const sql of BROKEN[template]) expect([sql, await query(sql)]).toEqual([sql, []]);
  });
});
