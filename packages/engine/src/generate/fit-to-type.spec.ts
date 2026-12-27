import { DATA_TYPES, FAKER_PROVIDERS_BY_TYPE, GENERATION_LOCALES } from '@relatrix/contracts';
import { allLocales } from '@faker-js/faker';
import { FakerEngine, formatSQL } from './engine';
import type { ColumnDef, TableDef } from '../types';
import { fitToType } from './fit-to-type';

const column = (overrides: Partial<ColumnDef>): ColumnDef => ({
  id: 'c', name: 'zzz', dataType: 'TEXT', isPrimaryKey: false, isNullable: false, isUnique: false,
  isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0, ...overrides,
});
const table = (col: ColumnDef): TableDef => ({ id: 't', name: 't', displayName: 'T', columns: [col] });
const values = (col: ColumnDef, count = 20, locale?: string) =>
  new FakerEngine(1, locale).generateTable(table(col), count, new Map(), new Map(), []).map((r) => r[col.name]);

describe('fitToType', () => {
  it.each([
    ['INTEGER', 12.7, 13], ['INTEGER', '42', 42], ['INTEGER', 'Ohio', undefined], ['INTEGER', 3_000_000_000, undefined],
    ['BIGINT', 3_000_000_000, 3_000_000_000], ['DECIMAL', '12.345', 12.35], ['DECIMAL', 1e9, undefined], ['DECIMAL', '', undefined],
    ['BOOLEAN', true, true], ['BOOLEAN', 'true', undefined],
    ['DATE', new Date(0), '1970-01-01'], ['TIMESTAMP', new Date(0), '1970-01-01T00:00:00.000Z'], ['DATE', 'word 1', undefined],
    ['UUID', 'x', undefined], ['UUID', '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f', '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f'],
    ['JSON', { a: 1 }, { a: 1 }], ['JSON', 'text', undefined],
    ['TEXT', 5, '5'], ['VARCHAR', 'a'.repeat(300), 'a'.repeat(255)], ['TEXT', null, undefined],
  ] as const)('%s, %j → %j', (type, value, expected) => {
    expect(fitToType(value, type)).toEqual(expected);
  });
});

describe('generated values fit the column', () => {
  const offered = DATA_TYPES.flatMap((type) => FAKER_PROVIDERS_BY_TYPE[type].map((provider) => [type, provider] as const));

  it.each(offered)('%s with %s', (dataType, fakerProvider) => {
    const made = values(column({ dataType, fakerProvider }));
    // Made by the provider itself, not the fallback, so it varies...
    // (the days of the last day are all the same one)
    expect(new Set(made).size).toBeGreaterThan(dataType === 'DATE' && fakerProvider === 'date.recent' ? 0 : 1);
    // ...and is already in the form the column stores
    for (const v of made) expect(fitToType(v, dataType)).toEqual(v);
  });

  // Names whose usual value is text
  it.each(['state', 'country_id', 'email', 'image_count', 'phone'])('a number column named %s gets numbers', (name) => {
    for (const v of values(column({ dataType: 'INTEGER', name }))) expect(typeof v).toBe('number');
  });

  it.each(['DATE', 'TIMESTAMP', 'BIGINT', 'DECIMAL', 'VARCHAR', 'UUID'] as const)('unique %s stays unique', (dataType) => {
    const made = values(column({ dataType, isUnique: true }), 1000);
    expect(new Set(made).size).toBe(1000);
    for (const v of made) expect(fitToType(v, dataType)).toEqual(v);
  });

  it('a unique BOOLEAN runs out: NULL if it may be, else a clear error', () => {
    expect(values(column({ dataType: 'BOOLEAN', isUnique: true, isNullable: true }), 5).filter((v) => v === null)).toHaveLength(3);
    expect(() => values(column({ dataType: 'BOOLEAN', isUnique: true }), 5)).toThrow(/Column "zzz" is unique/);
  });
});

describe('languages', () => {
  it('Faker knows every one that is offered', () => {
    expect(Object.keys(allLocales)).toEqual(expect.arrayContaining(Object.keys(GENERATION_LOCALES)));
  });

  it.each(Object.keys(GENERATION_LOCALES))('%s fills every kind of column', (locale) => {
    for (const name of ['first_name', 'city', 'street', 'phone', 'company', 'price', 'zip', 'state', 'job_title', 'description']) {
      expect(values(column({ name }), 3, locale).every((v) => String(v).length > 0)).toBe(true);
    }
  });

  it('changes the names', () => {
    expect(values(column({ name: 'first_name' }), 5, 'ja').join('')).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
    expect(values(column({ name: 'first_name' }), 5, 'en').join('')).toMatch(/^[\x00-\x7f]+$/);
  });

  it('falls back to English for one it does not know', () => {
    expect(values(column({ name: 'city' }), 3, 'xx_XX')).toEqual(values(column({ name: 'city' }), 3, 'en'));
  });
});

describe('formatSQL for MySQL', () => {
  const sql = (col: ColumnDef, value: unknown) =>
    formatSQL([table(col)], new Map([['t', [{ [col.name]: value }]]]), 'mysql');

  it('quotes names with backticks', () => {
    expect(sql(column({ name: 'a`b' }), 1)).toContain('INSERT INTO `t` (`a``b`)');
  });

  // MySQL reads \ as an escape, so \' would end the string early
  it('escapes backslashes and quotes', () => {
    expect(sql(column({}), "\\'; DROP TABLE t; --")).toContain("'\\\\''; DROP TABLE t; --'");
    expect(sql(column({ dataType: 'JSON' }), { a: '"' })).toContain(`'{"a":"\\\\""}'`);
  });

  it('writes timestamps as DATETIME, and leaves the same text alone in a TEXT column', () => {
    expect(sql(column({ dataType: 'TIMESTAMP' }), '2026-01-02T03:04:05.678Z')).toContain("'2026-01-02 03:04:05'");
    expect(sql(column({}), '2026-01-02T03:04:05.678Z')).toContain("'2026-01-02T03:04:05.678Z'");
  });
});
