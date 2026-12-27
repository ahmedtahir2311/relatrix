import { describe, expect, it } from 'vitest';
import { applySuggestion, aiDraftSchema, aiSuggestionsSchema, designFromDraft, draftSchemaSchema, findColumns, toIdentifier, type DraftColumn, type DraftTable, type SuggestedChange } from './assistant';
import { createSchemaSchema, replaceSchemaSchema, type Schema } from './schemas';
import { z } from 'zod';

const col = (name: string, extra: Partial<DraftColumn> = {}): DraftColumn => ({
  name, dataType: 'VARCHAR', isPrimaryKey: false, isRequired: false, isUnique: false, defaultValue: null, values: null, provider: null, references: null, ...extra,
});
const key = (extra: Partial<DraftColumn> = {}) => col('id', { dataType: 'SERIAL', isPrimaryKey: true, ...extra });
const to = (table: string, extra = {}) => ({ table, column: 'id', minChildren: 0, maxChildren: 5, onDelete: 'CASCADE' as const, ...extra });
const table = (name: string, ...columns: DraftColumn[]): DraftTable => ({ name, columns });

/** A draft as it is once saved. */
function build(...tables: DraftTable[]) {
  const { design, notes } = designFromDraft(tables);
  const dto = replaceSchemaSchema.parse({ name: 'x', ...design });
  const schema = {
    id: 's', name: 'x', description: null, version: 1, createdAt: '', updatedAt: '',
    tables: dto.tables.map((t) => ({ ...t, schemaId: 's', columns: t.columns.map((c) => ({ ...c, tableId: t.id })) })),
    relationships: dto.relationships.map((r) => ({ ...r, schemaId: 's' })),
  } as Schema;
  const find = (path: string) => {
    const [t, c] = path.split('.');
    return schema.tables.find((x) => x.name === t)!.columns.find((x) => x.name === c)!;
  };
  return { schema, notes, find };
}

describe('designFromDraft', () => {
  it('makes tables a schema can be created with, connected and laid out', () => {
    const { schema, notes } = build(
      table('Loans', key(), col('bookId', { dataType: 'INTEGER', isRequired: true, references: to('books') })),
      table('books', key(), col('title', { isRequired: true })),
    );
    expect(notes).toEqual([]);
    expect(schema.tables.map((t) => [t.name, t.displayName])).toEqual([['loans', 'Loans'], ['books', 'Books']]);
    const [loans, books] = schema.tables;
    expect(schema.relationships).toMatchObject([{ sourceTableId: loans.id, sourceColumnId: loans.columns[1].id, targetTableId: books.id, targetColumnId: books.columns[0].id, relationshipType: 'ONE_TO_MANY', maxCardinality: 5, onDelete: 'CASCADE' }]);
    expect(loans.columns[1]).toMatchObject({ name: 'book_id', isForeignKey: true, isNullable: false });
    expect(loans.positionX).toBeGreaterThan(books.positionX);
    expect(createSchemaSchema.safeParse({ name: 'library', design: designFromDraft([table('a', key())]).design }).success).toBe(true);
  });

  it('gives a connected column the type of the key', () => {
    const { find } = build(table('a', key({ dataType: 'UUID' })), table('b', key(), col('a_id', { dataType: 'INTEGER', references: to('a') })), table('c', key(), col('b_id', { references: to('b') })));
    expect([find('b.a_id').dataType, find('c.b_id').dataType]).toEqual(['UUID', 'INTEGER']);
  });

  it('gives every table a key', () => {
    const { schema, find } = build(table('notes', col('body')), table('tags', col('id'), col('label')));
    expect(schema.tables[0].columns.map((c) => [c.name, c.isPrimaryKey, c.position])).toEqual([['id', true, 0], ['body', false, 1]]);
    expect(find('tags.id')).toMatchObject({ isPrimaryKey: true, isNullable: false });
  });

  it('says what it left out', () => {
    const { schema, notes } = build(table('a', key(), col('x_id', { references: to('nowhere') })), table('A', key()), table('!!!', key()));
    expect(schema.tables).toHaveLength(1);
    expect(schema.relationships).toEqual([]);
    expect(notes).toEqual(['A second table called a was left out.', 'a.x_id isn’t connected: nowhere has no key it can point at.']);
  });

  it('keeps to the limits whatever the numbers say', () => {
    const { schema, notes } = build(...Array.from({ length: 45 }, (_, i) => table(`t${i}`, key(), col('p', { dataType: 'INTEGER', references: to('t0', { minChildren: -3, maxChildren: 1e12 }) }))));
    expect(schema.tables).toHaveLength(40);
    expect(notes).toEqual(['Only the first 40 tables were kept.']);
    expect(schema.relationships.every((r) => r.minCardinality === 0 && r.maxCardinality === 10_000)).toBe(true);
    const { schema: odd } = build(table('a', key()), table('b', key(), col('a_id', { references: to('a', { minChildren: 9, maxChildren: 2 }) })));
    expect(odd.relationships[0]).toMatchObject({ minCardinality: 2, maxCardinality: 2 });
  });

  it('lets a table point at itself, and never empties a column that needs a value', () => {
    const { schema, find } = build(
      table('staff', key(), col('boss_id', { dataType: 'INTEGER', isRequired: true, references: to('staff', { onDelete: 'SET_NULL' }) }), col('desk_id', { isRequired: true, references: to('desks', { onDelete: 'SET_NULL' }) })),
      table('desks', key()),
    );
    expect(find('staff.boss_id').isNullable).toBe(true);
    expect(schema.relationships.map((r) => r.onDelete)).toEqual(['SET_NULL', 'RESTRICT']);
  });

  it('pairs rows one to one when the column is unique', () => {
    const { schema } = build(table('users', key()), table('profiles', key(), col('user_id', { isUnique: true, references: to('users') })));
    expect(schema.relationships[0]).toMatchObject({ relationshipType: 'ONE_TO_ONE', maxCardinality: 1 });
  });

  it('takes fake data only where it fits', () => {
    const { find } = build(table('a', key({ values: ['1'] }),
      col('state', { values: ['new', 'in, progress', '', 'done'] }), col('code', { isUnique: true, values: ['x'] }),
      col('mail', { provider: 'internet.email' }), col('n', { dataType: 'INTEGER', provider: 'internet.email' }),
      col('long', { values: Array.from({ length: 200 }, (_, i) => `value ${i}`) })));
    expect(['a.id', 'a.state', 'a.code', 'a.mail', 'a.n'].map((p) => find(p).fakerProvider)).toEqual([null, 'list:new,in progress,done', null, 'internet.email', null]);
    expect(find('a.long').fakerProvider!.length).toBeLessThanOrEqual(500);
  });

  it.each([
    ['INTEGER', '5', '5'], ['INTEGER', '1); DROP TABLE x; --', null], ['BOOLEAN', 'TRUE', 'true'], ['TIMESTAMP', 'CURRENT_TIMESTAMP', 'now()'],
    ['TIMESTAMP', 'pg_sleep(100)', null], ['VARCHAR', "'draft'", 'draft'], ['VARCHAR', 'current_user', null], ['TEXT', "a' || version()", null], ['JSON', '{}', null],
  ] as const)('%s default %s → %s', (dataType, defaultValue, expected) => {
    expect(build(table('a', key(), col('c', { dataType, defaultValue }))).find('a.c').defaultValue).toBe(expected);
  });

  it.each([['customerId', 'customer_id'], ['Order Items', 'order_items'], ['2fa', '_2fa'], ['  __x-y__ ', 'x_y'], ['日本', '']])('names %s → %s', (from, expected) => {
    expect(toIdentifier(from)).toBe(expected);
  });
});

describe('applySuggestion', () => {
  const { schema } = build(
    table('customers', key(), col('email'), col('kind', { values: ['a', 'b'] })),
    table('orders', key(), col('customer_id', { dataType: 'INTEGER' }), col('note')),
  );
  const apply = (change: SuggestedChange) => applySuggestion(schema, change);
  const column = (s: Schema | null, t: number, name: string) => s!.tables[t].columns.find((c) => c.name === name);

  it('adds what is missing, and leaves the schema it got alone', () => {
    const before = JSON.stringify(schema);
    const added = apply({ kind: 'table', table: table('refunds', key(), col('order_id', { dataType: 'INTEGER', references: to('orders') })) })!;
    expect(added.tables[2]).toMatchObject({ name: 'refunds', schemaId: 's' });
    expect(added.tables.some((t, i) => i < 2 && t.positionX === added.tables[2].positionX && t.positionY === added.tables[2].positionY)).toBe(false);
    expect(added.relationships).toHaveLength(1);
    expect(column(apply({ kind: 'column', table: 'orders', column: col('placedAt', { dataType: 'TIMESTAMP' }) }), 1, 'placed_at')).toMatchObject({ dataType: 'TIMESTAMP', position: 3 });
    expect(apply({ kind: 'relationship', table: 'orders', column: 'customer_id', references: to('customers') })!.relationships).toHaveLength(1);
    expect(column(apply({ kind: 'unique', table: 'customers', column: 'kind' }), 0, 'kind')).toMatchObject({ isUnique: true, fakerProvider: null });
    expect(column(apply({ kind: 'fake_data', table: 'orders', column: 'note', provider: 'lorem.word' }), 1, 'note')).toMatchObject({ fakerProvider: 'lorem.word' });
    expect(JSON.stringify(schema)).toBe(before);
  });

  it.each<[string, SuggestedChange]>([
    ['a table that is there', { kind: 'table', table: table('Orders', key()) }],
    ['a column that is there', { kind: 'column', table: 'orders', column: col('Note') }],
    ['a table that is gone', { kind: 'unique', table: 'gone', column: 'x' }],
    ['a column that is gone', { kind: 'fake_data', table: 'orders', column: 'gone', provider: 'lorem.word' }],
    ['a link to nowhere', { kind: 'relationship', table: 'orders', column: 'customer_id', references: to('gone') }],
    ['a second key', { kind: 'primary_key', table: 'orders', columns: ['note'] }],
    ['a key that is unique already', { kind: 'unique', table: 'orders', column: 'id' }],
    ['an index', { kind: 'index', table: 'orders', columns: ['note'], sql: '' }],
  ])('refuses %s', (_, change) => expect(apply(change)).toBeNull());

  it('sets a key where there is none, and links to it only once', () => {
    const bare = JSON.parse(JSON.stringify(schema)) as Schema;
    bare.tables[1].columns[0].isPrimaryKey = false;
    const keyed = applySuggestion(bare, { kind: 'primary_key', table: 'orders', columns: ['id'] })!;
    expect(keyed.tables[1].columns[0]).toMatchObject({ isPrimaryKey: true, isNullable: false });
    const change: SuggestedChange = { kind: 'relationship', table: 'orders', column: 'customer_id', references: to('customers') };
    expect(applySuggestion(applySuggestion(schema, change)!, change)).toBeNull();
  });

  it('finds columns only when all of them are there', () => {
    expect(findColumns(schema, 'Orders', ['customerId', 'note'])!.columns.map((c) => c.name)).toEqual(['customer_id', 'note']);
    for (const names of [[], ['gone'], ['note', 'note']]) expect(findColumns(schema, 'orders', names)).toBeNull();
  });
});

describe('requests', () => {
  it('wants a real description, and one start for a schema', () => {
    expect(draftSchemaSchema.safeParse({ description: '  a shop ' }).success).toBe(false);
    expect(createSchemaSchema.safeParse({ name: 'x', template: 'shop', design: { tables: [], relationships: [] } }).success).toBe(false);
  });

  it.each([['draft', aiDraftSchema], ['suggestions', aiSuggestionsSchema]])('the %s shape has every field required and nothing extra, as providers ask', (_, schema) => {
    const check = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(check);
      if (typeof node !== 'object' || node === null) return;
      const { type, properties, required, additionalProperties } = node as Record<string, unknown>;
      if (type === 'object' && properties) {
        expect(additionalProperties).toBe(false);
        expect([...(required as string[])].sort()).toEqual(Object.keys(properties).sort());
      }
      Object.values(node).forEach(check);
    };
    check(z.toJSONSchema(schema));
  });
});
