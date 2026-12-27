import { describe, expect, it } from 'vitest';
import { createAccessKeySchema } from './access-keys';
import { applyProposal, proposedChangeSchema } from './proposals';
import { applyDdl } from './apply-ddl';
import { empty } from './test-schemas';

// With real IDs, which a schema needs to be saved
const SHOP = applyDdl(empty(), 'CREATE TABLE users (id UUID PRIMARY KEY); CREATE TABLE orders (id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users)').schema;

const propose = (sql: string, fakeData: object[] = [], start = SHOP) => {
  const { schema, lines, changed } = applyProposal(start, proposedChangeSchema.parse({ summary: 'x', sql, fakeData }));
  const column = (path: string) => schema.tables.find((t) => t.name === path.split('.')[0])?.columns.find((c) => c.name === path.split('.')[1]);
  return { schema, changed, column, of: (type: string) => lines.filter((l) => l.type === type).map((l) => l.message) };
};

describe('applyProposal', () => {
  it('adds a table with its link and fake data', () => {
    const { schema, changed, column, of } = propose(
      'CREATE TABLE reviews (id SERIAL PRIMARY KEY, user_id UUID NOT NULL REFERENCES users ON DELETE CASCADE, mood TEXT, stars INTEGER DEFAULT 5)',
      [{ table: 'reviews', column: 'mood', values: ['happy', 'cross'] }],
    );
    expect(changed).toBe(true);
    expect(schema.tables).toHaveLength(3);
    expect(schema.relationships).toHaveLength(2);
    expect(column('reviews.mood')?.fakerProvider).toBe('list:happy,cross');
    expect(column('reviews.stars')?.defaultValue).toBe('5');
    expect(of('error')).toEqual([]);
  });

  it('keeps an expression out of a default, and says so', () => {
    const { column, of } = propose("CREATE TABLE a (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), x TEXT DEFAULT pg_read_file('/etc/passwd'), at TIMESTAMP DEFAULT now()); ALTER TABLE a ALTER COLUMN x SET DEFAULT (SELECT 1)");
    expect(column('a.id')?.defaultValue).toBe('gen_random_uuid()');
    expect(column('a.at')?.defaultValue).toBe('now()');
    expect(column('a.x')?.defaultValue).toBeNull();
    expect(of('left_out')).toHaveLength(2);
  });

  it('changes nothing for what does not fit', () => {
    const { changed, of, schema } = propose('DROP TABLE nowhere; SELECT 1', [{ table: 'users', column: 'x', provider: null }, { table: 'users', column: 'id', values: ['a'] }]);
    expect(changed).toBe(false);
    expect(of('error')).toHaveLength(4);
    expect(schema).toEqual(SHOP);
  });

  it('leaves out a default that could not be saved', () => {
    const { changed, of } = propose(`CREATE TABLE t (id SERIAL PRIMARY KEY, x VARCHAR DEFAULT '${'a'.repeat(600)}')`, [], empty());
    expect(changed).toBe(true);
    expect(of('left_out')).toHaveLength(1);
  });

  it('needs something to do', () => {
    expect(proposedChangeSchema.safeParse({ summary: 'x', sql: ' ' }).success).toBe(false);
    expect(proposedChangeSchema.safeParse({ summary: ' ', sql: 'x' }).success).toBe(false);
  });
});

describe('createAccessKeySchema', () => {
  const id = '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f';
  it('makes a key that only reads, for 90 days', () => {
    expect(createAccessKeySchema.parse({ name: ' Claude ', schemaIds: [id] })).toEqual({ name: 'Claude', schemaIds: [id], canPropose: false, canGenerate: false, connectionIds: [], expiresInDays: 90 });
  });
  it('needs a choice of schemas, and generating before a database', () => {
    expect(createAccessKeySchema.safeParse({ name: 'x' }).success).toBe(false);
    expect(createAccessKeySchema.safeParse({ name: 'x', schemaIds: [] }).success).toBe(false);
    expect(createAccessKeySchema.safeParse({ name: 'x', schemaIds: null, connectionIds: [id] }).success).toBe(false);
    expect(createAccessKeySchema.safeParse({ name: 'x', schemaIds: null, expiresInDays: 7 }).success).toBe(false);
  });
});
