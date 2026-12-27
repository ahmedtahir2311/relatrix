import type { DbDialect, OnDeleteAction, RecipeFile } from '@relatrix/contracts';
import type { Generated } from '../generate/run';
import { topologicalSort } from '../generate/engine';
import type { ColumnDef, Design, TableDef } from '../types';
import { isNow } from '../sql/options';
import { camel, parseDefault, uniqueNames } from './names';

const ON_DELETE: Record<OnDeleteAction, string> = { CASCADE: 'cascade', SET_NULL: 'set null', RESTRICT: 'restrict', NO_ACTION: 'no action' };

/** Names the file uses itself. */
const RESERVED = ['sql', 'db', 'primaryKey'];

interface Writer {
  imports: Set<string>;
  usesSql: boolean;
}

function tableNames(design: Design): Map<string, string> {
  const helpers = ['varchar', 'text', 'integer', 'int', 'bigint', 'decimal', 'numeric', 'boolean', 'timestamp', 'datetime', 'date', 'uuid', 'serial', 'json', 'jsonb', 'pgTable', 'mysqlTable'];
  return uniqueNames(design.tables, (t) => camel(t.name), [...RESERVED, ...helpers]);
}

const fieldNames = (t: TableDef): Map<string, string> => uniqueNames(t.columns, (c) => camel(c.name));

/** Drizzle tables for a design. */
export function drizzleSchema(design: Design, dialect: DbDialect): string {
  const pg = dialect === 'postgresql';
  const names = tableNames(design);
  const make = pg ? 'pgTable' : 'mysqlTable';
  const file: Writer = { imports: new Set([make]), usesSql: false };

  const tables = topologicalSort(design.tables, design.relationships).map((t) => {
    const fields = fieldNames(t);
    const key = t.columns.filter((c) => c.isPrimaryKey);
    const linked = new Set<string>();
    const lines = t.columns.map((c) => {
      let code = columnType(c, pg, file);
      if (c.isPrimaryKey && key.length === 1) code += '.primaryKey()';
      else if (!c.isNullable || c.isPrimaryKey) code += '.notNull()';
      if (c.isUnique && !(c.isPrimaryKey && key.length === 1)) code += '.unique()';
      code += defaultOf(c, pg, file);
      const link = design.relationships.find((r) => r.sourceColumnId === c.id && !linked.has(c.id));
      const parent = design.tables.find((x) => x.id === link?.targetTableId);
      const target = parent?.columns.find((x) => x.id === link?.targetColumnId);
      if (link && parent && target) {
        linked.add(c.id);
        // A table that references itself, or one further down, needs the type spelled out
        const any = pg ? 'AnyPgColumn' : 'AnyMySqlColumn';
        file.imports.add(`type ${any}`);
        code += `.references((): ${any} => ${names.get(parent.id)}.${fieldNames(parent).get(target.id)}, { onDelete: '${ON_DELETE[link.onDelete ?? 'NO_ACTION']}' })`;
      }
      return `  ${fields.get(c.id)}: ${code},`;
    });
    let extra = '';
    if (key.length > 1) {
      file.imports.add('primaryKey');
      extra = `, (t) => [primaryKey({ columns: [${key.map((c) => `t.${fields.get(c.id)}`).join(', ')}] })]`;
    }
    return `export const ${names.get(t.id)} = ${make}('${t.name}', {\n${lines.join('\n')}\n}${extra});`;
  });

  return [
    ...(file.usesSql ? ["import { sql } from 'drizzle-orm';"] : []),
    `import { ${[...file.imports].sort((a, b) => a.replace('type ', '').localeCompare(b.replace('type ', ''))).join(', ')} } from 'drizzle-orm/${pg ? 'pg' : 'mysql'}-core';`,
    '',
    tables.join('\n\n'),
    '',
  ].join('\n');
}

function columnType(c: ColumnDef, pg: boolean, file: Writer): string {
  const use = (name: string, options = ''): string => {
    file.imports.add(name);
    return `${name}('${c.name}'${options})`;
  };
  switch (c.dataType) {
    case 'VARCHAR': return use('varchar', ', { length: 255 }');
    case 'TEXT': return pg || !(c.isPrimaryKey || c.isUnique || c.isForeignKey) ? use('text') : use('varchar', ', { length: 255 }');
    case 'INTEGER': return use(pg ? 'integer' : 'int');
    // Not 'number', which rounds large ones
    case 'BIGINT': return use('bigint', ", { mode: 'bigint' }");
    case 'DECIMAL': return use(pg ? 'numeric' : 'decimal', ', { precision: 10, scale: 2 }');
    case 'BOOLEAN': return use('boolean');
    case 'TIMESTAMP': return pg ? use('timestamp', ', { withTimezone: true }') : use('datetime');
    case 'DATE': return use('date', ", { mode: 'string' }");
    case 'UUID': return pg ? use('uuid') : use('varchar', ', { length: 36 }');
    case 'SERIAL': return pg ? use('serial') : `${use('int')}.autoincrement()`;
    case 'JSON': return use(pg ? 'jsonb' : 'json');
  }
}

function defaultOf(c: ColumnDef, pg: boolean, file: Writer): string {
  if (c.dataType === 'SERIAL') return '';
  const asSql = (text: string): string => {
    file.usesSql = true;
    return `.default(sql\`${text.replace(/[\\`$]/g, '\\$&')}\`)`;
  };
  const parsed = parseDefault(c.defaultValue);
  if (!parsed) {
    if (c.dataType === 'UUID' && c.isPrimaryKey && !c.isForeignKey) return pg ? '.defaultRandom()' : '.$defaultFn(() => crypto.randomUUID())';
    return c.dataType === 'TIMESTAMP' ? asSql('now()') : '';
  }
  if ('sql' in parsed) return asSql(pg || isNow(parsed.sql) ? parsed.sql : `(${parsed.sql})`);
  const { value } = parsed;
  if (['VARCHAR', 'TEXT', 'DATE'].includes(c.dataType)) return `.default(${JSON.stringify(String(value))})`;
  if (c.dataType === 'INTEGER' && Number.isInteger(value)) return `.default(${value})`;
  if (c.dataType === 'BOOLEAN' && typeof value === 'boolean') return `.default(${value})`;
  if (c.dataType === 'DECIMAL' && typeof value === 'number') return `.default('${value}')`;
  return asSql(typeof value === 'number' ? String(value) : `'${String(value).replace(/'/g, "''")}'`);
}

/** Rows that go into one INSERT. */
const BATCH = 500;

/** A seed file with every row in it. */
export function drizzleSeed(design: Design, { tables, data }: Generated, dialect: DbDialect): string {
  const names = tableNames(design);
  const filled = tables.filter((t) => (data.get(t.id)?.length ?? 0) > 0);
  const steps = filled.flatMap((t) => {
    const fields = fieldNames(t);
    const rows = data.get(t.id)!.map((row) => `    { ${t.columns.map((c) => `${fields.get(c.id)}: ${drizzleValue(row[c.name], c)}`).join(', ')} },`);
    return Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) => `  await db.insert(schema.${names.get(t.id)}).values([\n${rows.slice(i * BATCH, (i + 1) * BATCH).join('\n')}\n  ]);`);
  });
  const driver = dialect === 'postgresql' ? 'node-postgres' : 'mysql2';
  return [
    '// Made by Relatrix. Run it with: npx tsx seed.ts',
    `import { drizzle } from 'drizzle-orm/${driver}';`,
    "import * as schema from './schema';",
    '',
    'const db = drizzle(process.env.DATABASE_URL!);',
    '',
    'async function main() {',
    steps.join('\n'),
    '}',
    '',
    'main().then(() => process.exit(0), (error) => {\n  console.error(error);\n  process.exit(1);\n});',
    '',
  ].join('\n');
}

function drizzleValue(value: unknown, c: ColumnDef): string {
  if (value === null || value === undefined) return 'null';
  if (c.dataType === 'TIMESTAMP') return `new Date(${JSON.stringify(value)})`;
  if (c.dataType === 'BIGINT') return `BigInt(${JSON.stringify(String(value))})`;
  if (c.dataType === 'DECIMAL') return `'${String(value)}'`;
  return JSON.stringify(value);
}

export function drizzleFiles(design: Design, dialect: DbDialect, rows?: Generated): RecipeFile[] {
  return [
    { name: 'schema.ts', content: drizzleSchema(design, dialect) },
    ...(rows ? [{ name: 'seed.ts', content: drizzleSeed(design, rows, dialect) }] : []),
  ];
}
