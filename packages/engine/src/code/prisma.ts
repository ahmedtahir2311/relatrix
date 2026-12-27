import type { DbDialect, OnDeleteAction, RecipeFile } from '@relatrix/contracts';
import type { Generated } from '../generate/run';
import type { ColumnDef, Design, RelationshipDef, TableDef } from '../types';
import { camel, parseDefault, pascal, uniqueNames } from './names';

const ON_DELETE: Record<OnDeleteAction, string> = { CASCADE: 'Cascade', SET_NULL: 'SetNull', RESTRICT: 'Restrict', NO_ACTION: 'NoAction' };

interface Names {
  model: Map<string, string>;
  field: Map<string, string>;
}

function namesOf(design: Design): Names {
  return {
    model: uniqueNames(design.tables, (t) => pascal(t.name)),
    field: new Map(design.tables.flatMap((t) => [...uniqueNames(t.columns, (c) => (/^[A-Za-z]/.test(c.name) ? c.name : `f${c.name}`))])),
  };
}

/** A Prisma schema for a design. */
export function prismaSchema(design: Design, dialect: DbDialect): string {
  const names = namesOf(design);
  const models = design.tables.map((t) => model(design, t, names, dialect));
  return [
    `generator client {\n  provider = "prisma-client-js"\n}`,
    `datasource db {\n  provider = "${dialect}"\n  url      = env("DATABASE_URL")\n}`,
    ...models,
  ].join('\n\n') + '\n';
}

function model(design: Design, table: TableDef, names: Names, dialect: DbDialect): string {
  const key = table.columns.filter((c) => c.isPrimaryKey);
  const lines = table.columns.map((c) => {
    const field = names.field.get(c.id)!;
    const attributes = [
      c.isPrimaryKey && key.length === 1 ? '@id' : '',
      c.isUnique && !(c.isPrimaryKey && key.length === 1) ? '@unique' : '',
      defaultOf(c),
      field === c.name ? '' : `@map("${c.name}")`,
      nativeType(c, dialect),
    ];
    const optional = c.isNullable && !c.isPrimaryKey && c.dataType !== 'SERIAL' ? '?' : '';
    return `  ${[field, PRISMA_TYPES[c.dataType] + optional, ...attributes].filter(Boolean).join(' ')}`;
  });

  // Each link needs a field on both sides
  const used = new Set(table.columns.map((c) => names.field.get(c.id)!));
  const claim = (wanted: string): string => {
    let free = wanted;
    for (let n = 2; used.has(free); n++) free = `${wanted}${n}`;
    used.add(free);
    return free;
  };
  const links: string[] = [];
  design.relationships.forEach((r, i) => {
    const ends = endsOf(design, r);
    if (!ends) return;
    // The name ties the two fields together, however many links there are
    const name = `"link${i + 1}"`;
    if (ends.child === table) {
      const field = claim(camel(ends.from.name.replace(/_?id$/i, '') || ends.parent.name));
      const optional = ends.from.isNullable && !ends.from.isPrimaryKey ? '?' : '';
      links.push(`  ${field} ${names.model.get(ends.parent.id)}${optional} @relation(${name}, fields: [${names.field.get(ends.from.id)}], references: [${names.field.get(ends.to.id)}], onDelete: ${ON_DELETE[r.onDelete ?? 'NO_ACTION']})`);
    }
    if (ends.parent === table) {
      links.push(`  ${claim(camel(ends.child.name))} ${names.model.get(ends.child.id)}${isSingle(ends.child, ends.from) ? '?' : '[]'} @relation(${name})`);
    }
  });

  const block = [...(key.length > 1 ? [`  @@id([${key.map((c) => names.field.get(c.id)).join(', ')}])`] : []), `  @@map("${table.name}")`];
  return [`model ${names.model.get(table.id)} {`, ...lines, ...(links.length > 0 ? ['', ...links] : []), '', ...block, '}'].join('\n');
}

/** Links Prisma can express: to a column that is unique on its own. */
function endsOf(design: Design, r: RelationshipDef): { child: TableDef; parent: TableDef; from: ColumnDef; to: ColumnDef } | undefined {
  const child = design.tables.find((t) => t.id === r.sourceTableId);
  const parent = design.tables.find((t) => t.id === r.targetTableId);
  const from = child?.columns.find((c) => c.id === r.sourceColumnId);
  const to = parent?.columns.find((c) => c.id === r.targetColumnId);
  return child && parent && from && to && isSingle(parent, to) ? { child, parent, from, to } : undefined;
}

function isSingle(table: TableDef, c: ColumnDef): boolean {
  return c.isUnique || (c.isPrimaryKey && table.columns.filter((x) => x.isPrimaryKey).length === 1);
}

const PRISMA_TYPES: Record<ColumnDef['dataType'], string> = {
  VARCHAR: 'String', TEXT: 'String', INTEGER: 'Int', BIGINT: 'BigInt', DECIMAL: 'Decimal', BOOLEAN: 'Boolean',
  TIMESTAMP: 'DateTime', DATE: 'DateTime', UUID: 'String', SERIAL: 'Int', JSON: 'Json',
};

function nativeType(c: ColumnDef, dialect: DbDialect): string {
  const pg = dialect === 'postgresql';
  switch (c.dataType) {
    case 'VARCHAR': return '@db.VarChar(255)';
    // MySQL can't index TEXT, so Relatrix makes such a column a VARCHAR
    case 'TEXT': return pg || !(c.isPrimaryKey || c.isUnique || c.isForeignKey) ? '@db.Text' : '@db.VarChar(255)';
    case 'DECIMAL': return '@db.Decimal(10, 2)';
    case 'TIMESTAMP': return pg ? '@db.Timestamptz(6)' : '@db.DateTime(0)';
    case 'DATE': return '@db.Date';
    case 'UUID': return pg ? '@db.Uuid' : '@db.VarChar(36)';
    default: return '';
  }
}

function defaultOf(c: ColumnDef): string {
  if (c.dataType === 'SERIAL') return '@default(autoincrement())';
  const parsed = parseDefault(c.defaultValue);
  if (!parsed) {
    if (c.dataType === 'UUID' && c.isPrimaryKey) return '@default(uuid())';
    return c.dataType === 'TIMESTAMP' ? '@default(now())' : '';
  }
  if ('sql' in parsed) {
    if (/^(now|current_timestamp)(\(\))?$/i.test(parsed.sql)) return '@default(now())';
    return `@default(dbgenerated(${JSON.stringify(parsed.sql)}))`;
  }
  const { value } = parsed;
  if (['INTEGER', 'BIGINT'].includes(c.dataType)) return Number.isInteger(value) ? `@default(${value})` : '';
  if (c.dataType === 'DECIMAL') return typeof value === 'number' ? `@default(${value})` : '';
  if (c.dataType === 'BOOLEAN') return typeof value === 'boolean' ? `@default(${value})` : '';
  if (c.dataType === 'TIMESTAMP' || c.dataType === 'DATE') return `@default(dbgenerated(${JSON.stringify(`'${value}'`)}))`;
  return `@default(${JSON.stringify(String(value))})`;
}

/** A seed file with every row in it. */
export function prismaSeed(design: Design, { tables, data }: Generated): string {
  const names = namesOf(design);
  const steps = tables.filter((t) => (data.get(t.id)?.length ?? 0) > 0).map((t) => {
    const rows = data.get(t.id)!.map((row) => `    { ${t.columns.map((c) => `${names.field.get(c.id)}: ${prismaValue(row[c.name], c)}`).join(', ')} },`);
    const client = names.model.get(t.id)!;
    return `  await prisma.${client[0].toLowerCase() + client.slice(1)}.createMany({\n    data: [\n${rows.map((r) => `  ${r}`).join('\n')}\n    ],\n  });`;
  });
  return [
    '// Made by Relatrix. Run it with: npx prisma db seed',
    "import { Prisma, PrismaClient } from '@prisma/client';",
    '',
    'const prisma = new PrismaClient();',
    '',
    'async function main() {',
    steps.join('\n'),
    '}',
    '',
    'main().finally(() => prisma.$disconnect());',
    '',
  ].join('\n');
}

function prismaValue(value: unknown, c: ColumnDef): string {
  // A plain null would mean something else in a JSON column
  if (value === null || value === undefined) return c.dataType === 'JSON' ? 'Prisma.DbNull' : 'null';
  if (c.dataType === 'TIMESTAMP' || c.dataType === 'DATE') return `new Date(${JSON.stringify(value)})`;
  if (c.dataType === 'BIGINT') return `BigInt(${JSON.stringify(String(value))})`;
  return JSON.stringify(value);
}

export function prismaFiles(design: Design, dialect: DbDialect, rows?: Generated): RecipeFile[] {
  return [
    { name: 'prisma/schema.prisma', content: prismaSchema(design, dialect) },
    ...(rows ? [{ name: 'prisma/seed.ts', content: prismaSeed(design, rows) }] : []),
  ];
}
