import { buildSQL, buildTableSql } from './index';
import type { DataType } from '@relatrix/contracts';
import type { ColumnDef, RelationshipDef, TableDef } from '../types';
import type { BuildOptions } from './options';

const col = (name: string, extra: Partial<ColumnDef> = {}): ColumnDef => ({
  id: name, name, dataType: 'INTEGER', isPrimaryKey: false, isNullable: true, isUnique: false,
  isForeignKey: false, defaultValue: null, ...extra,
});
const table = (name: string, ...columns: ColumnDef[]): TableDef => ({ id: name, name, displayName: name, columns });
const rel = (from: string, fromCol: string, to: string, toCol: string, extra: Partial<RelationshipDef> = {}): RelationshipDef => ({
  id: `${from}.${fromCol}`, sourceTableId: from, sourceColumnId: fromCol, targetTableId: to, targetColumnId: toCol,
  onDelete: 'NO_ACTION', ...extra,
});
const options = (dialect: BuildOptions['dialect'], mode: BuildOptions['mode'] = 'safe'): BuildOptions => ({
  dialect, mode, schemaName: 'shop',
});
const DIALECTS = ['postgresql', 'mysql'] as const;

describe.each(DIALECTS)('sql-builder: %s', (dialect) => {
  const q = (name: string) => (dialect === 'mysql' ? `\`${name}\`` : `"${name}"`);
  const users = table('users', col('id', { isPrimaryKey: true }));
  const orders = table('orders', col('id', { isPrimaryKey: true }), col('user_id'));

  it('writes only the header for an empty schema', () => {
    const sql = buildSQL([], [], options(dialect));
    expect(sql).toContain('-- Schema: shop');
    expect(sql).not.toMatch(/CREATE|ALTER|DROP/);
  });

  it('buildTableSql gives the statement the full script contains', () => {
    for (const mode of ['safe', 'replace'] as const) {
      const one = buildTableSql(users, { dialect, mode });
      expect(one.includes('IF NOT EXISTS')).toBe(mode === 'safe');
      expect(buildSQL([users], [], options(dialect, mode))).toContain(one);
    }
  });

  it.each([
    ['42', '42'], ['-1.5', '-1.5'], ['true', 'TRUE'], ['null', 'NULL'], ['now()', 'now()'], ['draft', "'draft'"], ["it's", "'it''s'"], ["'draft'", "'draft'"], ["'not set'", "'not set'"],
  ])('default %s → %s', (defaultValue, expected) => {
    expect(buildTableSql(table('t', col('c', { defaultValue })), { dialect, mode: 'safe' })).toContain(`DEFAULT ${expected}`);
  });

  it('writes one constraint for a composite primary key', () => {
    const join = table('m2m', col('a', { isPrimaryKey: true }), col('b', { isPrimaryKey: true }));
    expect(buildTableSql(join, { dialect, mode: 'safe' })).toContain(`PRIMARY KEY (${q('a')}, ${q('b')})`);
  });

  it('does not repeat UNIQUE on a primary key', () => {
    expect(buildTableSql(table('t', col('id', { isPrimaryKey: true, isUnique: true })), { dialect, mode: 'safe' })).not.toContain('UNIQUE');
  });

  it.each([['CASCADE', 'CASCADE'], ['SET_NULL', 'SET NULL'], ['RESTRICT', 'RESTRICT'], ['NO_ACTION', 'NO ACTION']] as const)(
    'ON DELETE %s', (onDelete, expected) => {
      const sql = buildSQL([users, orders], [rel('orders', 'user_id', 'users', 'id', { onDelete })], options(dialect));
      expect(sql).toContain(`ON DELETE ${expected};`);
    },
  );

  it.each([
    ['target table', rel('orders', 'user_id', 'nope', 'id')],
    ['source column', rel('orders', 'nope', 'users', 'id')],
    ['target column', rel('orders', 'user_id', 'users', 'nope')],
  ])('leaves out a foreign key whose %s is missing', (_case, broken) => {
    expect(buildSQL([users, orders], [broken], options(dialect))).not.toContain('FOREIGN KEY');
  });

  // The builder means to skip it, but the table sort returns an entry for a
  // source table that does not exist
  it('leaves out a foreign key whose source table is missing', () => {
    expect(buildSQL([users], [rel('nope', 'user_id', 'users', 'id')], options(dialect))).not.toContain('FOREIGN KEY');
  });

  it('writes an index once for relationships that share a column', () => {
    const shared = rel('orders', 'user_id', 'users', 'id');
    const sql = buildSQL([users, orders], [shared, { ...shared, id: 'again' }], options(dialect));
    expect(sql.match(/CREATE INDEX/g)).toHaveLength(1);
  });

  it('creates every table of a cycle, then links them', () => {
    const a = table('a', col('id'), col('b_id'));
    const b = table('b', col('id'), col('a_id'));
    const sql = buildSQL([a, b], [rel('a', 'b_id', 'b', 'id'), rel('b', 'a_id', 'a', 'id')], options(dialect));
    expect(sql.match(/CREATE TABLE/g)).toHaveLength(2);
    expect(sql.lastIndexOf('CREATE TABLE')).toBeLessThan(sql.indexOf('ALTER TABLE'));
  });

  it('keeps generated names within the identifier limit', () => {
    const long = 'x'.repeat(63);
    const sql = buildSQL([users, table(long, col(long, { isUnique: true }))], [rel(long, long, 'users', 'id')], options(dialect));
    const names = [...sql.matchAll(/["`]([a-z_]+)["`]/g)].map((m) => m[1]);
    expect(Math.max(...names.map((n) => n.length))).toBeLessThanOrEqual(dialect === 'mysql' ? 64 : 63);
  });

  // The display name is free text and goes into a `--` comment. The data
  // export (formatSQL) already strips line breaks; this does not.
  it('a line break in a display name cannot start a new SQL statement', () => {
    const evil = { ...users, displayName: 'x\nDROP TABLE secrets;' };
    expect(buildSQL([evil], [], options(dialect))).not.toMatch(/^DROP TABLE secrets/m);
  });
});

describe('sql-builder: MySQL limits', () => {
  const sql = (extra: Partial<ColumnDef>) => buildTableSql(table('t', col('c', extra)), { dialect: 'mysql', mode: 'safe' });

  it('gives an indexed TEXT column a length', () => {
    for (const key of ['isUnique', 'isPrimaryKey', 'isForeignKey'] as const) {
      expect(sql({ dataType: 'TEXT', [key]: true })).toContain('`c` VARCHAR(255)');
    }
  });

  it('makes a SERIAL column that is no primary key a key', () => {
    expect(sql({ dataType: 'SERIAL' })).toMatch(/AUTO_INCREMENT[^]*UNIQUE \(`c`\)/);
  });

  it.each([
    [{ dataType: 'TEXT', defaultValue: 'x' }, "DEFAULT ('x')"],
    [{ dataType: 'JSON', defaultValue: "'{}'" }, "DEFAULT ('{}')"],
    [{ dataType: 'UUID', defaultValue: 'gen_random_uuid()' }, 'DEFAULT (UUID())'],
    [{ dataType: 'INTEGER', defaultValue: '1 + 1' }, 'DEFAULT (1 + 1)'],
    [{ dataType: 'TIMESTAMP', defaultValue: 'NOW()' }, 'DEFAULT NOW()'],
  ] as const)('%j → %s', (extra, expected) => {
    expect(sql(extra)).toContain(expected);
  });
});

describe('sql-builder: column types', () => {
  const types: Array<[DataType, string, string]> = [
    ['VARCHAR', 'VARCHAR(255)', 'VARCHAR(255)'], ['TEXT', 'TEXT', 'TEXT'], ['INTEGER', 'INTEGER', 'INT'],
    ['BIGINT', 'BIGINT', 'BIGINT'], ['DECIMAL', 'DECIMAL(10,2)', 'DECIMAL(10,2)'], ['BOOLEAN', 'BOOLEAN', 'BOOLEAN'],
    ['TIMESTAMP', 'TIMESTAMPTZ', 'DATETIME'], ['DATE', 'DATE', 'DATE'], ['UUID', 'UUID', 'VARCHAR(36)'],
    ['SERIAL', 'SERIAL', 'INT'], ['JSON', 'JSONB', 'JSON'],
  ];
  it.each(types)('%s → %s / %s', (dataType, pg, my) => {
    const t = table('t', col('c', { dataType }));
    expect(buildTableSql(t, { dialect: 'postgresql', mode: 'safe' })).toContain(`"c" ${pg}`);
    expect(buildTableSql(t, { dialect: 'mysql', mode: 'safe' })).toContain(`\`c\` ${my}`);
  });
});
