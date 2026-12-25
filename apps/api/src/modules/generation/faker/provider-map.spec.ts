import { Faker, en } from '@faker-js/faker';
import { FakerEngine, formatCSV, formatSQL, type ColumnDef, type TableDef } from './faker.engine';
import { NAME_PATTERNS, callFakerProvider, valueFromNamePattern } from './provider-map';

const faker = new Faker({ locale: [en], seed: 1 });

const column = (overrides: Partial<ColumnDef> = {}): ColumnDef => ({
  id: 'c1', name: 'zzz', dataType: 'TEXT', isPrimaryKey: false, isNullable: true, isUnique: false,
  isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0, ...overrides,
});
const table = (...columns: ColumnDef[]): TableDef => ({ id: 't1', name: 't', displayName: 'T', columns });
const values = (col: ColumnDef, count = 1) =>
  new FakerEngine(1).generateTable(table(col), count, new Map(), new Map(), []).map((r) => r[col.name]);

describe('valueFromNamePattern', () => {
  it.each([
    ['email', /@/],
    ['last_login_ip', /[.:]/],
    ['website', /^https?:/],
    ['api_key', /^[a-zA-Z0-9]{32}$/],
    ['sku', /^[A-Z0-9]{8}$/],
    ['created_at', /^\d{4}-\d\d-\d\dT/],
    ['birth_date', /^\d{4}-\d\d-\d\d$/],
    ['status', /^(active|inactive|pending)$/],
    ['gender', /^(male|female|other)$/],
    ['currency', /^[A-Z]{3}$/],
  ])('%s', (name, shape) => {
    expect(String(valueFromNamePattern(faker, name))).toMatch(shape);
  });

  it.each([['price', 0, 1000], ['quantity', 1, 100], ['age', 18, 90], ['rating', 1, 5], ['year', 1990, 2025]])(
    '%s is a number between %i and %i',
    (name, min, max) => {
      const value = valueFromNamePattern(faker, name) as number;
      expect(value).toBeGreaterThanOrEqual(min);
      expect(value).toBeLessThanOrEqual(max);
    },
  );

  it('every pattern produces a value', () => {
    for (const { pattern, call } of NAME_PATTERNS) expect([pattern, call(faker) ?? 'missing']).not.toContain('missing');
  });

  it('returns null when nothing matches', () => {
    expect(valueFromNamePattern(faker, 'zzz')).toBeNull();
  });
});

describe('callFakerProvider', () => {
  it('calls module.method', () => {
    expect(callFakerProvider(faker, 'internet.email')).toMatch(/@/);
  });

  it.each(['word', 'nope.email', 'internet.nope'])('falls back to a word for %s', (provider) => {
    expect(typeof callFakerProvider(faker, provider)).toBe('string');
  });

  it.failing('BUG: only reaches the modules of Faker, not object internals', () => {
    expect(typeof callFakerProvider(faker, 'constructor.constructor')).toBe('string');
  });

  // These are what the web app offers in FAKER_PROVIDERS_BY_TYPE
  // (features/schemas/lib/constants.ts). They are names from an older Faker, so
  // the column gets a random word, which a numeric or UUID column cannot store.
  it.failing.each([
    ['random.int', 'number'],
    ['datatype.number', 'number'],
    ['datatype.float', 'number'],
  ])('BUG: %s, offered in the column form, gives a %s', (provider, type) => {
    expect(typeof callFakerProvider(faker, provider)).toBe(type);
  });
  it.failing('BUG: datatype.uuid, offered in the column form, gives a UUID', () => {
    expect(callFakerProvider(faker, 'datatype.uuid')).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('FakerEngine values', () => {
  it.each([
    ['INTEGER', 'number'], ['BIGINT', 'number'], ['DECIMAL', 'number'], ['BOOLEAN', 'boolean'],
    ['TIMESTAMP', 'string'], ['DATE', 'string'], ['UUID', 'string'], ['JSON', 'object'],
    ['VARCHAR', 'string'], ['TEXT', 'string'],
  ] as const)('%s column without a hint → %s', (dataType, type) => {
    expect(typeof values(column({ dataType }))[0]).toBe(type);
  });

  it('numbers integer primary keys from 1', () => {
    expect(values(column({ isPrimaryKey: true, dataType: 'INTEGER' }), 3)).toEqual([1, 2, 3]);
  });

  it('prefers an explicit provider over the column name', () => {
    expect(values(column({ name: 'email', fakerProvider: 'location.zipCode' }))[0]).not.toMatch(/@/);
  });

  it.each([
    ['by name', column({ name: 'status', isUnique: true })],
    ['by type', column({ isUnique: true })],
    ['by provider', column({ isUnique: true, fakerProvider: 'datatype.boolean' })],
  ])('keeps a unique text column unique once values run out (%s)', (_case, col) => {
    expect(new Set(values(col, 300)).size).toBe(300);
  });

  // `true_x7Pq` is what a BOOLEAN column gets for its third row
  it.failing('BUG: keeps the column type once unique values run out', () => {
    const types = new Set(values(column({ dataType: 'INTEGER', name: 'rating', isUnique: true }), 50).map((v) => typeof v));
    expect([...types]).toEqual(['number']);
  });

  it('gives a foreign key with no parent rows NULL, or a value if it must have one', () => {
    const rel = [{ sourceTableId: 't1', sourceColumnId: 'c1', targetTableId: 't1', targetColumnId: 'c0' }];
    const make = (isNullable: boolean) =>
      new FakerEngine(1).generateTable(table(column({ dataType: 'INTEGER', isNullable })), 1, new Map(), new Map(), rel)[0].zzz;
    expect(make(true)).toBeNull();
    expect(typeof make(false)).toBe('number');
  });

  it('returns no rows for a count of 0', () => {
    expect(values(column(), 0)).toEqual([]);
  });
});

describe('export formats', () => {
  const cols = ['a', 'b', 'c', 'd', 'e'].map((name, position) => column({ id: name, name, position }));
  const row = { a: "O'Hara", b: 1.5, c: true, d: { k: "it's" }, e: new Date(0) };

  it('escapes SQL literals', () => {
    const sql = formatSQL([table(...cols)], new Map([['t1', [row]]]));
    expect(sql).toContain(`('O''Hara', 1.5, TRUE, '{"k":"it''s"}', '1970-01-01T00:00:00.000Z')`);
  });

  it('cannot be broken out of with a quote', () => {
    const sql = formatSQL([table(column())], new Map([['t1', [{ zzz: "'); DROP TABLE t; --" }]]]));
    expect(sql).toContain(`('''); DROP TABLE t; --')`);
  });

  it('quotes CSV cells holding quotes, commas or line breaks', () => {
    const csv = formatCSV(table(column({ name: 'x' }), column({ name: 'y' })), [{ x: 'say "hi"', y: 'a\nb' }, { x: { k: 1 } }]);
    expect(csv).toBe('x,y\n"say ""hi""","a\nb"\n"{""k"":1}",');
  });
});
