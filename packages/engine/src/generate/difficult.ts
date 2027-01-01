import { MAX_LISTED_ROWS, type DataType, type DbDialect, type DifficultRow, type RefusalCheck } from '@relatrix/contracts';
import type { Faker } from '@faker-js/faker';
import type { ColumnDef, Design, TableDef } from '../types';
import { quoteIdent, sqlLiteral, type GeneratedData } from './engine';
import { exactCount } from './realism';

type Row = Record<string, unknown>;
interface Case {
  test: string;
  value: unknown;
}

const TEXT_CASES: Case[] = [
  { test: 'Empty text, which is not the same as no value', value: '' },
  { test: 'One very long word that cannot wrap', value: 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen'.repeat(2) },
  { test: 'Right-to-left text', value: 'مرحبا بالعالم' },
  { test: 'Right-to-left text with numbers and brackets', value: 'שלום (123) עולם – ABC' },
  { test: 'Emoji made of several characters', value: '👩‍👩‍👧‍👦 🏳️‍🌈 👍🏽' },
  { test: 'Letters with stacked accents', value: 'Z̷̢a̶̛l̵͝g̸̈o̷͠' },
  { test: 'Quotes, a backslash and a semicolon', value: `O'Brien "Bob" \\ ; --` },
  { test: 'HTML that must be shown, not run', value: '<script>alert(1)</script>' },
  { test: 'A formula that a spreadsheet would run', value: '=1+1' },
  { test: 'The word NULL', value: 'NULL' },
  { test: 'Spaces at both ends', value: '  spaced  ' },
  { test: 'A line break and a tab', value: 'first line\nsecond\tline' },
  { test: 'Characters that cannot be seen', value: 'in​visi‍ble' },
];

const CASES: Record<DataType, Case[]> = {
  VARCHAR: [{ test: 'The longest text that fits (255 characters)', value: 'W'.repeat(255) }, ...TEXT_CASES],
  TEXT: [{ test: 'A very long text (10,000 characters)', value: 'Lorem ipsum '.repeat(834).slice(0, 10_000) }, ...TEXT_CASES],
  INTEGER: [
    { test: 'Zero', value: 0 },
    { test: 'A negative number', value: -1 },
    { test: 'The largest INTEGER', value: 2_147_483_647 },
    { test: 'The smallest INTEGER', value: -2_147_483_648 },
  ],
  BIGINT: [
    { test: 'Zero', value: 0 },
    { test: 'The largest BIGINT, which JavaScript rounds', value: '9223372036854775807' },
    { test: 'The first number JavaScript cannot tell from the next', value: '9007199254740993' },
  ],
  DECIMAL: [
    { test: 'Zero', value: 0 },
    { test: 'One cent', value: 0.01 },
    { test: 'A negative amount', value: -0.01 },
    { test: 'The largest amount that fits', value: 99_999_999.99 },
  ],
  BOOLEAN: [],
  TIMESTAMP: [
    { test: 'The last second of a leap day', value: '2024-02-29T23:59:59.000Z' },
    { test: 'The last second of a year', value: '2025-12-31T23:59:59.000Z' },
    { test: 'The hour that clocks skip in Europe in spring', value: '2025-03-30T01:30:00.000Z' },
    { test: 'The hour that clocks repeat in the United States in autumn', value: '2025-11-02T06:30:00.000Z' },
    { test: 'Past 2038, when 32-bit clocks run out', value: '2038-01-19T03:14:08.000Z' },
    { test: 'Just after 1970, which reads as no date in some code', value: '1970-01-01T00:00:01.000Z' },
  ],
  DATE: [
    { test: 'A leap day', value: '2024-02-29' },
    { test: 'The last day of a year', value: '2025-12-31' },
    { test: 'A day in week 1 of the next year', value: '2024-12-30' },
    { test: 'A year with no leap day, though it divides by four', value: '1900-02-28' },
    { test: 'The far future', value: '9999-12-31' },
  ],
  UUID: [],
  SERIAL: [],
  JSON: [
    { test: 'An empty object', value: {} },
    { test: 'An empty list', value: [] },
    { test: 'Nested values with a null and an empty key', value: { a: [{ b: null, '': [[]] }], 'quote"': "it's" } },
  ],
};
const NO_VALUE: Case = { test: 'No value (NULL)', value: null };

/**
 * Puts values that break things into a share of the rows, and says where. Each
 * test comes up once before any comes up twice. Keys and links stay whole, so
 * the database still takes every row.
 */
export function addDifficult(faker: Faker, tables: TableDef[], data: GeneratedData, percent: number): { rows: DifficultRow[]; total: number } {
  const listed: DifficultRow[] = [];
  let total = 0;
  for (const table of tables) {
    const rows = data.get(table.id) ?? [];
    // The values of a list are the only ones its column can have
    const columns = table.columns.filter((c) => !c.isPrimaryKey && !c.isForeignKey && c.dataType !== 'SERIAL' && !/^(list|match|sum|avg|count):/.test(c.fakerProvider ?? ''));
    const cases = columns.flatMap((column) => [...CASES[column.dataType], ...(column.isNullable ? [NO_VALUE] : [])].map((c) => ({ ...c, column })));
    if (rows.length === 0 || cases.length === 0) continue;

    const chosen = faker.helpers.shuffle(rows.map((_, i) => i)).slice(0, Math.max(1, exactCount(rows.length, percent)));
    let queue: typeof cases = [];
    const used = new Set<string>();
    for (const i of chosen) {
      if (queue.length === 0) queue = faker.helpers.shuffle([...cases]);
      const next = queue.pop()!;
      if (next.column.isUnique && next.value !== null) {
        // The same value twice is a different test, and one the database refuses
        const once = `${next.column.id} ${next.test}`;
        if (used.has(once) || rows.some((r) => r[next.column.name] === next.value)) continue;
        used.add(once);
      }
      rows[i][next.column.name] = next.value;
      total++;
      if (listed.length < MAX_LISTED_ROWS) listed.push({ table: table.name, key: keyOf(table, rows[i]), column: next.column.name, test: next.test });
    }
  }
  return { rows: listed, total };
}

/** INSERTs that each break one rule of the design. A database that takes one is missing that rule. */
export function refusals(design: Design, tables: TableDef[], data: GeneratedData, dialect: DbDialect): RefusalCheck[] {
  const checks: RefusalCheck[] = [];
  for (const table of tables) {
    const rows = data.get(table.id) ?? [];
    if (rows.length === 0) continue;
    const template = rows[0];
    const fresh = freshRow(table, rows);
    const add = (test: string, change: Record<string, string>): void => {
      const values = table.columns.map((c) => change[c.name] ?? sqlLiteral(fresh[c.name], c.dataType, dialect));
      const columns = table.columns.map((c) => quoteIdent(c.name, dialect)).join(', ');
      checks.push({ table: table.name, test, sql: `INSERT INTO ${quoteIdent(table.name, dialect)} (${columns}) VALUES (${values.join(', ')});` });
    };
    const first = (test: (c: ColumnDef) => boolean): ColumnDef | undefined => table.columns.find(test);
    const same = (columns: ColumnDef[]): Record<string, string> => Object.fromEntries(columns.map((c) => [c.name, sqlLiteral(template[c.name], c.dataType, dialect)]));

    const key = table.columns.filter((c) => c.isPrimaryKey);
    if (key.length > 0) add(`A second row with the same ${key.map((c) => c.name).join(' and ')}`, same(key));
    for (const c of table.columns) {
      if (c.isUnique && !c.isPrimaryKey && template[c.name] !== null) add(`The same ${c.name} twice`, same([c]));
      // MySQL numbers a row itself when it is given no number
      if (!c.isNullable && c.dataType !== 'SERIAL' && !c.isPrimaryKey) add(`No value for ${c.name}, which is required`, { [c.name]: 'NULL' });
    }
    for (const r of design.relationships.filter((x) => x.sourceTableId === table.id)) {
      const c = first((x) => x.id === r.sourceColumnId);
      const parent = design.tables.find((t) => t.id === r.targetTableId);
      const missing = c && parent && missingKey(c.dataType);
      if (missing) add(`A ${c.name} that is not in ${parent.name}`, { [c.name]: missing });
    }
    const free = (types: DataType[]) => (c: ColumnDef): boolean => types.includes(c.dataType) && !c.isPrimaryKey && !c.isForeignKey;
    const text = first(free(['VARCHAR']));
    if (text) add(`A ${text.name} of 300 characters`, { [text.name]: `'${'x'.repeat(300)}'` });
    const integer = first(free(['INTEGER']));
    if (integer) add(`A ${integer.name} past the largest INTEGER`, { [integer.name]: '2147483648' });
    const day = first(free(['DATE', 'TIMESTAMP']));
    if (day) add(`February 29 in a year without one, as ${day.name}`, { [day.name]: "'2023-02-29'" });
  }
  return checks;
}

/** A valid row that repeats no key: a refused copy is refused for its one fault. */
function freshRow(table: TableDef, rows: Row[]): Row {
  const row: Row = { ...rows[0] };
  table.columns.forEach((c, i) => {
    if (!c.isPrimaryKey && !c.isUnique && c.dataType !== 'SERIAL') return;
    if (['SERIAL', 'INTEGER', 'BIGINT', 'DECIMAL'].includes(c.dataType)) row[c.name] = 2_000_000_000 - i;
    else if (c.dataType === 'UUID') row[c.name] = `ffffffff-ffff-4fff-8fff-${String(i).padStart(12, '0')}`;
    else if (c.dataType === 'DATE' || c.dataType === 'TIMESTAMP') row[c.name] = c.dataType === 'DATE' ? '1899-01-01' : '1899-01-01T00:00:00.000Z';
    else if (c.dataType === 'VARCHAR' || c.dataType === 'TEXT') row[c.name] = `relatrix-check-${i}`;
  });
  // A key of links has to point at rows that exist. Their pair may be taken,
  // which is refused as well
  for (const c of table.columns) if (c.isForeignKey) row[c.name] = rows[0][c.name];
  return row;
}

function missingKey(type: DataType): string | undefined {
  if (type === 'UUID') return "'ffffffff-ffff-4fff-8fff-ffffffffffff'";
  if (type === 'VARCHAR' || type === 'TEXT') return "'relatrix-missing'";
  return ['INTEGER', 'BIGINT'].includes(type) ? '2000000999' : undefined;
}

function keyOf(table: TableDef, row: Row): Record<string, string> {
  return Object.fromEntries(table.columns.filter((c) => c.isPrimaryKey).map((c) => [c.name, String(row[c.name])]));
}
