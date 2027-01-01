import { buildSample, type GenerationJob, type SampleDesign, type Schema, type SchemaTemplate } from '@relatrix/contracts';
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
const SAMPLES: Record<SampleDesign, string[]> = {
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

const TEMPLATES: Record<SchemaTemplate, string[]> = {
  erp: [
    'SELECT 1 FROM purchase_order_lines l JOIN purchase_orders o ON o.id = l.purchase_order_id JOIN vendor_products p ON p.id = l.vendor_product_id WHERE p.vendor_id <> o.vendor_id',
    'SELECT 1 FROM customer_invoices i JOIN sales_orders o ON o.id = i.sales_order_id WHERE i.customer_id <> o.customer_id OR i.issued_at < o.placed_at',
    'SELECT 1 FROM journal_lines l JOIN gl_accounts d ON d.id = l.debit_account_id JOIN gl_accounts c ON c.id = l.credit_account_id WHERE d.company_id <> c.company_id',
    'SELECT e.id FROM journal_entries e JOIN journal_lines l ON l.journal_entry_id = e.id GROUP BY e.id, e.total HAVING e.total <> SUM(l.amount)',
    'SELECT s.id FROM stock_levels s JOIN stock_movements m ON m.stock_level_id = s.id GROUP BY s.id, s.on_hand HAVING s.on_hand <> SUM(m.change)',
  ],
  crm: [
    'SELECT c.id FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id, c.lifetime_value, c.order_count HAVING c.lifetime_value <> COALESCE(SUM(o.total), 0) OR c.order_count <> COUNT(o.id)',
    'SELECT 1 FROM orders o JOIN customer_addresses a ON a.id = o.shipping_address_id WHERE a.customer_id <> o.customer_id',
    'SELECT 1 FROM return_items r JOIN return_requests q ON q.id = r.return_request_id JOIN order_items i ON i.id = r.order_item_id WHERE i.order_id <> q.order_id',
    'SELECT a.id FROM loyalty_accounts a JOIN loyalty_transactions t ON t.account_id = a.id GROUP BY a.id, a.points_balance HAVING a.points_balance <> SUM(t.points)',
  ],
  wms: [
    'SELECT 1 FROM inventory_balances b JOIN lots_batches l ON l.id = b.lot_id JOIN locations p ON p.id = b.location_id WHERE l.product_id <> b.product_id OR p.warehouse_id <> b.warehouse_id',
    'SELECT b.id FROM inventory_balances b JOIN inventory_transactions t ON t.balance_id = b.id GROUP BY b.id, b.on_hand HAVING b.on_hand <> SUM(t.change)',
    'SELECT 1 FROM pick_tasks t JOIN pick_lists l ON l.id = t.pick_list_id JOIN fulfillment_order_items i ON i.id = t.order_item_id WHERE i.order_id <> l.order_id',
    'SELECT 1 FROM shipment_items x JOIN shipments s ON s.id = x.shipment_id JOIN fulfillment_order_items i ON i.id = x.order_item_id WHERE i.order_id <> s.order_id',
  ],
  saas: [
    'SELECT 1 FROM invoices i JOIN subscriptions s ON s.id = i.subscription_id WHERE i.tenant_id <> s.tenant_id',
    'SELECT 1 FROM tenant_members m JOIN roles r ON r.id = m.role_id WHERE m.tenant_id <> r.tenant_id',
    'SELECT i.id FROM invoices i LEFT JOIN payments p ON p.invoice_id = i.id GROUP BY i.id, i.amount_paid, i.status HAVING i.amount_paid <> COALESCE(SUM(p.amount), 0) OR (COUNT(p.id) = 0 AND i.status = \'paid\')',
    "SELECT 1 FROM plans WHERE name = 'Free' AND price_cents <> 0",
  ],
};
/** How to create each. New IDs every time: two schemas can't share them. */
const DESIGNS: Array<[string, () => object, string[]]> = [
  ...(Object.keys(SAMPLES) as SampleDesign[]).map((name): [string, () => object, string[]] => [`sample ${name}`, () => ({ design: buildSample(name) }), SAMPLES[name]]),
  ...(Object.keys(TEMPLATES) as SchemaTemplate[]).map((template): [string, () => object, string[]] => [template, () => ({ template }), TEMPLATES[template]]),
];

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

  it.each(DESIGNS)('%s: takes every row, and they agree', async (_name, start, broken) => {
    await reset();
    const schema = (await user.post('/schemas', { name: 'business', ...start() }).expect(201)).body.data as Schema;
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
    for (const sql of broken) expect([sql, await query(sql)]).toEqual([sql, []]);
    // MySQL takes a while to make the ERP's tables, and longer on a busy computer
  }, 180_000);
});
