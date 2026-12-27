import type { DataType, DbDialect, OnDeleteAction } from '@relatrix/contracts';
import { fromMysql, fromPostgres } from './default-value';
import type { IDbDriver } from './db-driver.interface';

/** The tables of a database, as far as Relatrix understands them. */
export interface DbSnapshot {
  dialect: DbDialect;
  tables: DbTable[];
}

export interface DbTable {
  name: string;
  columns: DbColumn[];
  primaryKey: DbKey | null;
  /** UNIQUE constraints and plain unique indexes. */
  uniques: DbKey[];
  /** Other indexes, without partial ones and those on expressions. */
  indexes: DbKey[];
  foreignKeys: DbForeignKey[];
}

export interface DbColumn {
  name: string;
  /** As the database writes it, e.g. "character varying(100)". */
  type: string;
  /** The design types it can stand for, best first. Empty when there is none. */
  dataTypes: DataType[];
  isNullable: boolean;
  /** In the form a design holds, null when there is none. */
  defaultValue: string | null;
  /** SERIAL, IDENTITY or AUTO_INCREMENT. */
  autoIncrement: boolean;
  /** Worked out by the database from other columns. */
  generated: boolean;
  /** MySQL: what a MODIFY has to repeat to keep, such as a comment. */
  attributes: string;
  /** MySQL: a foreign key needs the same one on both sides. */
  collation: string | null;
}

export interface DbKey {
  name: string;
  columns: string[];
  /** PostgreSQL drops a constraint and an index in different ways. */
  isConstraint: boolean;
}

export interface DbForeignKey {
  name: string;
  columns: string[];
  refTable: string;
  refColumns: string[];
  onDelete: OnDeleteAction;
  /** SET DEFAULT, which a design can't hold; onDelete is then NO_ACTION. */
  setsDefault: boolean;
}

/** Reads the tables of the database the driver is connected to. Changes nothing. */
export async function readSnapshot(driver: Pick<IDbDriver, 'executeQuery'>, dialect: DbDialect): Promise<DbSnapshot> {
  const query = async <T>(sql: string): Promise<T[]> => (await driver.executeQuery(sql)).rows as T[];
  return { dialect, tables: dialect === 'postgresql' ? await readPostgres(query) : await readMysql(query) };
}

type Query = <T>(sql: string) => Promise<T[]>;

function emptyTable(name: string): DbTable {
  return { name, columns: [], primaryKey: null, uniques: [], indexes: [], foreignKeys: [] };
}

function addKey(table: DbTable, key: DbKey, kind: { primary: boolean; unique: boolean }): void {
  if (kind.primary) table.primaryKey = key;
  else (kind.unique ? table.uniques : table.indexes).push(key);
}

// ── PostgreSQL ───────────────────────────────────────────────────────────────

/** Tables of the schema new tables go into, without those an extension owns. */
const PG_TABLES = `
  SELECT c.oid, c.relname FROM pg_catalog.pg_class c
  WHERE c.relnamespace = (SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = current_schema())
    AND c.relkind IN ('r', 'p') AND NOT c.relispartition
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')`;

/** Column numbers of a table, as a JSON list of names in the same order. */
const pgNames = (table: string, numbers: string): string => `
  (SELECT json_agg(a.attname ORDER BY k.n) FROM unnest(${numbers}) WITH ORDINALITY k(num, n)
    JOIN pg_catalog.pg_attribute a ON a.attrelid = ${table} AND a.attnum = k.num)`;

const PG_ON_DELETE: Record<string, OnDeleteAction> = { a: 'NO_ACTION', r: 'RESTRICT', c: 'CASCADE', n: 'SET_NULL', d: 'NO_ACTION' };

async function readPostgres(query: Query): Promise<DbTable[]> {
  const columns = await query<{
    table: string; name: string | null; type: string; required: boolean; default: string | null; identity: boolean; generated: boolean;
  }>(`
    SELECT t.relname AS "table", a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type,
      a.attnotnull AS required, pg_get_expr(d.adbin, d.adrelid) AS "default",
      a.attidentity <> '' AS identity, a.attgenerated <> '' AS generated
    FROM (${PG_TABLES}) t
    LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
    LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = t.oid AND d.adnum = a.attnum
    ORDER BY t.relname, a.attnum`);
  const keys = await query<{ table: string; name: string; columns: string[]; primary: boolean; unique: boolean; constraint: boolean }>(`
    SELECT t.relname AS "table", ic.relname AS name, i.indisprimary AS "primary", i.indisunique AS "unique",
      EXISTS (SELECT 1 FROM pg_catalog.pg_constraint con WHERE con.conindid = ic.oid AND con.contype IN ('p', 'u')) AS "constraint",
      ${pgNames('t.oid', '(i.indkey::int2[])[0:i.indnkeyatts - 1]')} AS columns
    FROM (${PG_TABLES}) t
    JOIN pg_catalog.pg_index i ON i.indrelid = t.oid
    JOIN pg_catalog.pg_class ic ON ic.oid = i.indexrelid
    WHERE i.indpred IS NULL AND i.indexprs IS NULL AND i.indisvalid
    ORDER BY ic.relname`);
  const foreignKeys = await query<{ table: string; name: string; columns: string[]; refTable: string; refColumns: string[]; onDelete: string }>(`
    SELECT t.relname AS "table", con.conname AS name, rt.relname AS "refTable", con.confdeltype AS "onDelete",
      ${pgNames('con.conrelid', 'con.conkey')} AS columns,
      ${pgNames('con.confrelid', 'con.confkey')} AS "refColumns"
    FROM (${PG_TABLES}) t
    JOIN pg_catalog.pg_constraint con ON con.conrelid = t.oid AND con.contype = 'f' AND con.conparentid = 0
    JOIN (${PG_TABLES}) rt ON rt.oid = con.confrelid
    ORDER BY con.conname`);

  const tables = new Map<string, DbTable>();
  for (const c of columns) {
    if (!tables.has(c.table)) tables.set(c.table, emptyTable(c.table));
    if (c.name === null) continue;
    const dataTypes = postgresTypes(c.type);
    const numbersItself = c.identity || /^nextval\(/i.test(c.default ?? '');
    // A SERIAL is an INTEGER. There is none for BIGINT, which stays one.
    if (numbersItself && dataTypes[0] === 'INTEGER') dataTypes.unshift('SERIAL');
    tables.get(c.table)!.columns.push({
      name: c.name,
      type: c.type,
      dataTypes,
      isNullable: !c.required,
      defaultValue: numbersItself || c.generated ? null : fromPostgres(c.default, isText(dataTypes)),
      autoIncrement: numbersItself,
      generated: c.generated,
      attributes: '',
      collation: null,
    });
  }
  for (const k of keys) addKey(tables.get(k.table)!, { name: k.name, columns: k.columns, isConstraint: k.constraint }, k);
  for (const { table, onDelete, ...fk } of foreignKeys) {
    tables.get(table)!.foreignKeys.push({ ...fk, onDelete: PG_ON_DELETE[onDelete], setsDefault: onDelete === 'd' });
  }
  return [...tables.values()];
}

export function postgresTypes(type: string): DataType[] {
  if (type.endsWith('[]')) return [];
  const name = type.replace(/\(.*?\)/, '').trim();
  switch (name) {
    case 'character varying':
    case 'character':
      return ['VARCHAR'];
    case 'text':
    case 'citext':
      return ['TEXT'];
    case 'integer':
    case 'smallint':
      return ['INTEGER'];
    case 'bigint':
      return ['BIGINT'];
    case 'numeric':
    case 'real':
    case 'double precision':
    case 'money':
      return ['DECIMAL'];
    case 'boolean':
      return ['BOOLEAN'];
    case 'timestamp with time zone':
    case 'timestamp without time zone':
      return ['TIMESTAMP'];
    case 'date':
      return ['DATE'];
    case 'uuid':
      return ['UUID'];
    case 'json':
    case 'jsonb':
      return ['JSON'];
    default:
      return [];
  }
}

// ── MySQL ────────────────────────────────────────────────────────────────────

const MYSQL_ON_DELETE: Record<string, OnDeleteAction> = {
  CASCADE: 'CASCADE', 'SET NULL': 'SET_NULL', RESTRICT: 'RESTRICT', 'NO ACTION': 'NO_ACTION', 'SET DEFAULT': 'NO_ACTION',
};

async function readMysql(query: Query): Promise<DbTable[]> {
  // Every column has an alias: MySQL 8 names them in capitals
  const names = await query<{ name: string }>(`
    SELECT TABLE_NAME AS name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME`);
  const columns = await query<{
    table: string; name: string; type: string; nullable: string; default: string | null; extra: string; collation: string | null; comment: string;
  }>(`
    SELECT TABLE_NAME AS \`table\`, COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable,
      COLUMN_DEFAULT AS \`default\`, EXTRA AS extra, COLLATION_NAME AS collation, COLUMN_COMMENT AS comment
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION`);
  const keys = await query<{ table: string; name: string; column: string | null; other: number; part: number | null }>(`
    SELECT TABLE_NAME AS \`table\`, INDEX_NAME AS name, COLUMN_NAME AS \`column\`, NON_UNIQUE AS other, SUB_PART AS part
    FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`);
  const foreignKeys = await query<{ table: string; name: string; column: string; refTable: string; refColumn: string; onDelete: string }>(`
    SELECT k.TABLE_NAME AS \`table\`, k.CONSTRAINT_NAME AS name, k.COLUMN_NAME AS \`column\`,
      k.REFERENCED_TABLE_NAME AS refTable, k.REFERENCED_COLUMN_NAME AS refColumn, r.DELETE_RULE AS onDelete
    FROM information_schema.KEY_COLUMN_USAGE k
    JOIN information_schema.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME AND r.TABLE_NAME = k.TABLE_NAME
    WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_SCHEMA = DATABASE()
    ORDER BY k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION`);

  const tables = new Map(names.map(({ name }) => [name, emptyTable(name)]));
  for (const c of columns) {
    const table = tables.get(c.table);
    if (!table) continue; // a view's
    const dataTypes = mysqlTypes(c.type, c.name);
    const autoIncrement = /auto_increment/i.test(c.extra);
    if (autoIncrement && dataTypes[0] === 'INTEGER') dataTypes.unshift('SERIAL');
    const generated = /(virtual|stored|persistent) generated/i.test(c.extra);
    const onUpdate = /on update \S+/i.exec(c.extra)?.[0];
    table.columns.push({
      name: c.name,
      type: c.type,
      dataTypes,
      isNullable: c.nullable === 'YES',
      defaultValue: generated ? null : fromMysql(c.default, /default_generated/i.test(c.extra), isText(dataTypes)),
      autoIncrement,
      generated,
      attributes: (onUpdate ? ` ${onUpdate}` : '') + (c.comment ? ` COMMENT '${c.comment.replace(/\\/g, '\\\\').replace(/'/g, "''")}'` : ''),
      collation: c.collation,
    });
  }

  const byIndex = new Map<string, typeof keys>();
  for (const k of keys) byIndex.set(`${k.table}\0${k.name}`, [...(byIndex.get(`${k.table}\0${k.name}`) ?? []), k]);
  for (const parts of byIndex.values()) {
    // On an expression, or on the start of a value
    if (parts.some((p) => p.column === null || p.part !== null)) continue;
    const { table, name, other } = parts[0];
    const primary = name === 'PRIMARY';
    const key = { name, columns: parts.map((p) => p.column!), isConstraint: primary };
    addKey(tables.get(table) ?? emptyTable(table), key, { primary, unique: Number(other) === 0 });
  }
  for (const fk of foreignKeys) {
    const list = tables.get(fk.table)?.foreignKeys;
    const known = list?.find((f) => f.name === fk.name);
    if (known) {
      known.columns.push(fk.column);
      known.refColumns.push(fk.refColumn);
    } else {
      list?.push({
        name: fk.name, columns: [fk.column], refTable: fk.refTable, refColumns: [fk.refColumn],
        onDelete: MYSQL_ON_DELETE[fk.onDelete], setsDefault: fk.onDelete === 'SET DEFAULT',
      });
    }
  }
  return [...tables.values()];
}

export function mysqlTypes(type: string, column: string): DataType[] {
  const [, name, size] = /^(\w+)(?:\((\d+))?/.exec(type.toLowerCase()) ?? [];
  switch (name) {
    case 'char':
    case 'varchar':
      // UUID columns are text of this length
      if (size !== '36') return ['VARCHAR'];
      return name === 'char' || /(^|_)(id|uuid|guid)$/i.test(column) ? ['UUID', 'VARCHAR'] : ['VARCHAR', 'UUID'];
    case 'tinytext':
    case 'text':
    case 'mediumtext':
    case 'longtext':
      return ['TEXT'];
    case 'tinyint':
      return size === '1' ? ['BOOLEAN'] : ['INTEGER'];
    case 'smallint':
    case 'mediumint':
    case 'int':
      return ['INTEGER'];
    case 'bigint':
      return ['BIGINT'];
    case 'decimal':
    case 'float':
    case 'double':
      return ['DECIMAL'];
    case 'datetime':
    case 'timestamp':
      return ['TIMESTAMP'];
    case 'date':
      return ['DATE'];
    case 'json':
      return ['JSON'];
    default:
      return [];
  }
}

function isText([type]: DataType[]): boolean {
  return type === undefined || ['VARCHAR', 'TEXT', 'JSON', 'UUID'].includes(type);
}
