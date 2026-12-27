import { designFromDraft, replaceSchemaSchema, type AiSuggestions, type DraftColumn, type Schema } from '@relatrix/contracts';
import { describeSchema } from './prompts';
import { toSuggestions } from './suggestions';

const col = (name: string, extra: Partial<DraftColumn> = {}): DraftColumn => ({
  name, dataType: 'VARCHAR', isPrimaryKey: false, isRequired: false, isUnique: false, defaultValue: null, values: null, provider: null, references: null, ...extra,
});
const id = col('id', { dataType: 'SERIAL', isPrimaryKey: true });
const to = (table: string) => ({ table, column: 'id', minChildren: 0, maxChildren: 5, onDelete: 'RESTRICT' as const });
const { design } = designFromDraft([
  { name: 'customers', columns: [id, col('email', { isUnique: true }), col('segment'), col('plan', { values: ['secret_a', 'secret_b'], defaultValue: 'secret_a' })] },
  { name: 'orders', columns: [id, col('customer_id', { dataType: 'INTEGER' }), col('shop_id', { references: to('customers') }), col('placed_at', { dataType: 'TIMESTAMP' }), col('extra', { dataType: 'JSON' })] },
]);
const dto = replaceSchemaSchema.parse({ name: 'shop', ...design });
const schema = {
  id: 's', name: 'shop', description: 'private words', version: 1, createdAt: '', updatedAt: '',
  tables: dto.tables.map((t) => ({ ...t, schemaId: 's', columns: t.columns.map((c) => ({ ...c, tableId: t.id })) })),
  relationships: dto.relationships.map((r) => ({ ...r, schemaId: 's' })),
} as Schema;

const none: AiSuggestions = { tables: [], columns: [], primaryKeys: [], relationships: [], unique: [], indexes: [], fakeData: [] };
const titles = (answer: Partial<AiSuggestions>) => toSuggestions(schema, { ...none, ...answer }).map((s) => s.title);
const reason = 'Because.';

describe('toSuggestions', () => {
  it('keeps what fits, in order, with an id each', () => {
    const result = toSuggestions(schema, {
      ...none,
      relationships: [{ table: 'orders', column: 'customer_id', references: to('customers'), reason: ` ${'x'.repeat(400)}` }],
      tables: [{ table: { name: 'Refunds', columns: [id] }, reason }],
      columns: [{ table: 'orders', column: col('status'), reason }],
      indexes: [{ table: 'orders', columns: ['placed_at'], reason }],
      fakeData: [{ table: 'customers', column: 'segment', values: ['retail', 'trade'], provider: null, reason }],
    });
    expect(result.map((s) => [s.id, s.title])).toEqual([
      ['1', 'Connect orders.customer_id to customers'], ['2', 'Add a table: refunds'], ['3', 'Add status to orders'],
      ['4', 'Fitting fake data for customers.segment'], ['5', 'Index orders by placed_at'],
    ]);
    expect(result[0].reason).toHaveLength(300);
    expect(result[3].change).toMatchObject({ provider: 'list:retail,trade' });
    expect(result[4].change).toMatchObject({ sql: 'CREATE INDEX "idx_orders_placed_at" ON "orders" ("placed_at");' });
  });

  it('drops what is there already, what names something else, and repeats', () => {
    expect(titles({
      tables: [{ table: { name: 'Orders', columns: [id] }, reason }],
      columns: [{ table: 'orders', column: col('placed_at'), reason }, { table: 'nowhere', column: col('x'), reason }],
      primaryKeys: [{ table: 'orders', columns: ['placed_at'], reason }],
      unique: [{ table: 'customers', column: 'email', reason }, { table: 'customers', column: 'segment', reason }, { table: 'customers', column: 'segment', reason }],
      // Chosen by the user already
      fakeData: [{ table: 'customers', column: 'plan', values: ['x'], provider: null, reason }, { table: 'orders', column: 'placed_at', values: null, provider: 'date.past', reason }],
    })).toEqual(['Make customers.segment unique']);
  });

  it('never repeats an index, or passes on SQL from the AI', () => {
    expect(titles({
      indexes: [
        ...['id', 'shop_id', 'extra', 'x"); DROP TABLE orders; --'].map((c) => ({ table: 'orders', columns: [c], reason })),
        { table: 'customers', columns: ['email'], reason }, { table: 'orders', columns: [], reason }, { table: 'orders', columns: ['shop_id', 'placed_at'], reason },
      ],
    })).toEqual(['Index orders by shop_id, placed_at']);
  });
});

describe('describeSchema', () => {
  it('sends names and types, and nothing else the user filled in', () => {
    const text = describeSchema(schema);
    expect(JSON.parse(text).tables[1]).toEqual({
      name: 'orders',
      columns: [
        { name: 'id', type: 'SERIAL', primaryKey: true, required: true }, { name: 'customer_id', type: 'INTEGER' },
        { name: 'shop_id', type: 'INTEGER', references: 'customers.id' }, { name: 'placed_at', type: 'TIMESTAMP' }, { name: 'extra', type: 'JSON' },
      ],
    });
    expect(JSON.parse(text).tables[0].columns[2]).toEqual({ name: 'segment', type: 'VARCHAR', unclear: true });
    expect(text).not.toMatch(/secret|private/);
  });
});
