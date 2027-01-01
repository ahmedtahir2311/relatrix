import { Faker, allLocales, base, en, type LocaleDefinition } from '@faker-js/faker';
import type { DataType, DbDialect } from '@relatrix/contracts';
import type { ColumnDef, RelationshipDef, TableDef } from '../types';
import { fitToType } from './fit-to-type';
import { valueFromNamePattern, callFakerProvider } from './provider-map';
import { keyLinks, limitsOf, linksToEarlier, makePairsUnique, pickParents } from './parents';
import { addUpChildren, alignParents, matchColumns } from './column-rules';
import { FactPlan } from './facts';
import { Ledger, arrangeDates, arrangeLines, matchStatus, type Draft } from './realism';
import { topologicalSortTables } from '../topological-sort';

export type GeneratedData = Map<string, Array<Record<string, unknown>>>;

/** The locale, its language, then English for whatever those leave out. */
function localeChain(locale: string): LocaleDefinition[] {
  const all = allLocales as Record<string, LocaleDefinition | undefined>;
  const chain = [all[locale], all[locale.split('_')[0]], en, base];
  return chain.filter((l, i): l is LocaleDefinition => l !== undefined && chain.indexOf(l) === i);
}

/** The stretch of time that every row falls in. */
export interface TimeWindow {
  start: number;
  end: number;
  pick: (faker: Faker, from: number, to: number) => number;
}

interface ParentPicks {
  table: TableDef;
  rows: Array<Record<string, unknown>>;
  /** The column of the parent that the foreign key repeats. */
  target: string;
  picks: number[];
}

export class FakerEngine {
  readonly faker: Faker;
  private readonly realistic: boolean;
  private readonly now: number;
  private readonly facts?: FactPlan;
  private readonly window?: TimeWindow;
  readonly drafts = new Map<string, Draft[]>();
  private readonly edges = new WeakMap<Set<unknown>, number>();

  /**
   * realistic: rows that agree with each other (see realism.ts). Without it,
   * every value is made on its own. The same seed gives the same rows for a day.
   */
  constructor(seed?: number, locale = 'en', options: { realistic?: boolean; now?: Date; facts?: FactPlan; window?: TimeWindow } = {}) {
    this.realistic = options.realistic ?? false;
    this.now = Math.floor((options.now ?? new Date()).getTime() / 86_400_000) * 86_400_000;
    this.facts = options.facts;
    this.window = options.window;
    if (this.window) this.now = this.window.end;
    this.faker = new Faker({ locale: localeChain(locale) });
    if (seed !== undefined) this.faker.seed(seed);
    // Otherwise "last year" would depend on the second the job ran
    this.faker.setDefaultRefDate(new Date(this.now));
  }

  generateTable(
    table: TableDef,
    count: number,
    allTables: Map<string, TableDef>,
    generatedData: GeneratedData,
    relationships: RelationshipDef[],
  ): Array<Record<string, unknown>> {
    const parents = this.parentsOf(table, count, allTables, generatedData, relationships);
    const fkMappings = relationships
      .filter((r) => r.sourceTableId === table.id)
      .map((r) => ({ columnId: r.sourceColumnId, targetTableId: r.targetTableId, targetColumnId: r.targetColumnId }));

    // Track unique values per unique column (columnId → set of used values)
    const usedValues = new Map<string, Set<unknown>>();
    for (const col of table.columns) {
      if (col.isPrimaryKey || col.isUnique) usedValues.set(col.id, new Set());
    }

    const rows: Array<Record<string, unknown>> = [];

    for (let i = 0; i < count; i++) {
      const row: Record<string, unknown> = {};

      for (const col of table.columns) {
        const parent = parents.get(col.id);
        row[col.name] = parent
          ? (parent.rows[parent.picks[i]]?.[parent.target] ?? (col.isNullable ? null : this.fallbackByType(col)))
          : this.generateValue(col, i, fkMappings, allTables, generatedData, usedValues);
      }

      rows.push(row);
    }

    if (!this.realistic) return rows;
    return this.arrange(table, rows, parents, relationships);
  }

  /** Makes totals match what they total. Call it once every table has its rows. */
  finish(sorted: TableDef[], relationships: RelationshipDef[], generatedData: GeneratedData): void {
    if (!this.realistic) return;
    const ledger = new Ledger(sorted, relationships, generatedData, this.drafts);
    ledger.addUp(this.faker);
    this.facts?.fitAmounts(ledger, generatedData);
    ledger.pay();
    this.facts?.addDuplicates(this.faker, generatedData);
    addUpChildren(sorted, relationships, generatedData);
    // Once more, for those that go by a total or a status
    for (const table of sorted) matchColumns(table, generatedData.get(table.id) ?? []);
  }

  /** Which parent each row belongs to, for the foreign keys that can't be picked freely. */
  private parentsOf(
    table: TableDef,
    count: number,
    allTables: Map<string, TableDef>,
    generatedData: GeneratedData,
    relationships: RelationshipDef[],
  ): Map<string, ParentPicks> {
    const links = linksToEarlier(table, (id) => (generatedData.get(id)?.length ?? 0) > 0, relationships);
    const inKey = keyLinks(table, links);
    const picked = new Map<string, ParentPicks>();
    for (const link of links) {
      const limits = limitsOf(link, table, this.realistic);
      const parent = allTables.get(link.targetTableId);
      const target = parent?.columns.find((c) => c.id === link.targetColumnId);
      if (!parent || !target || (!this.realistic && limits.max === Infinity && !inKey.includes(link))) continue;
      const rows = generatedData.get(parent.id)!;
      const picks = pickParents(this.faker, count, rows.length, limits, this.realistic);
      this.facts?.favourOne(this.faker, link.sourceColumnId, picks, rows.length, limits);
      picked.set(link.sourceColumnId, { table: parent, rows, target: target.name, picks });
    }
    if (this.realistic) {
      alignParents(table, picked, {
        faker: this.faker, relationships, drafts: this.drafts,
        isTaken: (columnId) => inKey.some((l) => l.sourceColumnId === columnId) || (this.facts?.decidesLink(columnId) ?? false),
      });
    }
    const pairs = inKey.map((l) => picked.get(l.sourceColumnId)).filter((p) => p !== undefined);
    if (pairs.length > 1) makePairsUnique(this.faker, pairs.map((p) => p.picks), pairs.map((p) => p.rows.length));
    return picked;
  }

  private arrange(
    table: TableDef,
    rows: Array<Record<string, unknown>>,
    parents: Map<string, ParentPicks>,
    relationships: RelationshipDef[],
  ): Array<Record<string, unknown>> {
    matchColumns(table, rows);
    const drafts = rows.map((row, i): Draft => {
      const own = [...parents].map(([columnId, p]) => ({ columnId, index: p.picks[i], draft: this.drafts.get(p.table.id)?.[p.picks[i]] }));
      return {
        row,
        parents: new Map(own.map((p) => [p.columnId, p.index])),
        from: Math.max(-Infinity, ...own.map((p) => p.draft?.from ?? -Infinity)),
        until: Math.min(Infinity, ...own.map((p) => p.draft?.until ?? Infinity)),
      };
    });

    const plan = this.facts?.datesOf(this.faker, table, (columnId, index) => {
      const parent = parents.get(columnId)!;
      const from = (d?: Draft): Pick<Draft, 'from' | 'until'> => d ?? { from: -Infinity, until: Infinity };
      return { value: parent.rows[index][parent.target], count: parent.rows.length, ...from(this.drafts.get(parent.table.id)?.[index]) };
    });
    const window = this.window && { latest: this.window.end, history: this.window.end - this.window.start, pick: (from: number, to: number) => this.window!.pick(this.faker, from, to) };
    arrangeDates(this.faker, table, drafts, this.now, plan ?? window);
    matchStatus(this.faker, table, drafts);
    arrangeLines(this.faker, table, drafts, [...parents].map(([columnId, p]) => ({ columnId, table: p.table, rows: p.rows })));

    // Numbered in the order things happened
    const numbered = table.columns.filter((c) => c.dataType === 'SERIAL' || (c.isPrimaryKey && !c.isForeignKey && !c.fakerProvider && typeof rows[0]?.[c.name] === 'number'));
    const numbers = rows.map((row) => numbered.map((c) => row[c.name]));
    drafts.sort((a, b) => a.from - b.from);
    drafts.forEach(({ row }, i) => numbered.forEach((c, k) => (row[c.name] = numbers[i][k])));

    // A row can belong to one of the same table that came before it
    for (const link of relationships) {
      const [column, target] = [link.sourceColumnId, link.targetColumnId].map((id) => table.columns.find((c) => c.id === id));
      if (link.sourceTableId !== table.id || link.targetTableId !== table.id || !column?.isNullable || !target || column.isUnique) continue;
      drafts.forEach(({ row }, i) => {
        if (i > 0 && this.faker.datatype.boolean(0.8)) row[column.name] = drafts[this.faker.number.int({ min: 0, max: i - 1 })].row[target.name];
      });
    }

    this.drafts.set(table.id, drafts);
    return drafts.map((d) => d.row);
  }

  private generateValue(
    col: ColumnDef,
    rowIndex: number,
    fkMappings: Array<{ columnId: string; targetTableId: string; targetColumnId: string }>,
    allTables: Map<string, TableDef>,
    generatedData: GeneratedData,
    usedValues: Map<string, Set<unknown>>,
  ): unknown {
    // 1. Serial / auto-increment PK
    if (col.dataType === 'SERIAL') return rowIndex + 1;

    // 2. FK column — pick from parent table
    const fkMap = fkMappings.find((m) => m.columnId === col.id);
    if (fkMap) {
      const parentRows = generatedData.get(fkMap.targetTableId);
      if (parentRows && parentRows.length > 0) {
        const targetTable = allTables.get(fkMap.targetTableId);
        const targetCol = targetTable?.columns.find((c) => c.id === fkMap.targetColumnId);
        if (targetCol) {
          const parentRow = parentRows[this.faker.number.int({ min: 0, max: parentRows.length - 1 })];
          return parentRow[targetCol.name] ?? null;
        }
      }
      // Self-reference or parent not generated yet
      return col.isNullable ? null : this.fallbackByType(col);
    }

    // 3. Explicit faker provider
    if (col.fakerProvider) {
      const provider = col.fakerProvider;
      return this.pick(col, () => callFakerProvider(this.faker, provider), usedValues);
    }

    // 4. PK with UUID type
    if (col.isPrimaryKey && col.dataType === 'UUID') {
      return this.faker.string.uuid();
    }

    // 5. PK with a numeric or text type
    if (col.isPrimaryKey) {
      const value = fitToType(rowIndex + 1, col.dataType);
      if (value !== undefined) return value;
    }

    // 6. Name pattern match, else 7. by data type
    return this.pick(col, () => valueFromNamePattern(this.faker, col.name), usedValues);
  }

  /** A value from `generate` if the column can store it, else one made for its type. */
  private pick(col: ColumnDef, generate: () => unknown, usedValues: Map<string, Set<unknown>>): unknown {
    return this.ensureUnique(col, () => fitToType(generate(), col.dataType) ?? this.fallbackByType(col), usedValues);
  }

  private fallbackByType(col: ColumnDef): unknown {
    switch (col.dataType) {
      case 'INTEGER':
      case 'BIGINT': return this.faker.number.int({ min: 1, max: 100_000 });
      case 'DECIMAL': return parseFloat(this.faker.number.float({ min: 0, max: 10_000, fractionDigits: 2 }).toFixed(2));
      case 'BOOLEAN': return this.faker.datatype.boolean();
      case 'TIMESTAMP': return this.faker.date.past().toISOString();
      case 'DATE': return this.faker.date.past().toISOString().split('T')[0];
      case 'UUID': return this.faker.string.uuid();
      case 'JSON': return {};
      case 'VARCHAR':
      case 'TEXT':
      default: return this.faker.lorem.word();
    }
  }

  private ensureUnique(
    col: ColumnDef,
    generate: () => unknown,
    usedValues: Map<string, Set<unknown>>,
  ): unknown {
    const tracked = usedValues.get(col.id);
    if (!tracked) return generate(); // not a unique column — just generate

    for (let attempt = 0; attempt < 20; attempt++) {
      const value = generate();
      if (!tracked.has(value)) {
        this.track(col, tracked, value);
        return value;
      }
    }
    const value = this.unusedValue(col, tracked, generate);
    this.track(col, tracked, value);
    return value;
  }

  private track(col: ColumnDef, used: Set<unknown>, value: unknown): void {
    used.add(value);
    const edge = this.edges.get(used);
    if (edge !== undefined) this.edges.set(used, furthest(col, edge, value));
  }

  /** The highest number, or the earliest date, of the values so far. Looks through all of them only once. */
  private edgeOf(col: ColumnDef, used: Set<unknown>, start: number): number {
    let edge = this.edges.get(used);
    if (edge === undefined) {
      edge = start;
      for (const value of used) edge = furthest(col, edge, value);
      this.edges.set(used, edge);
    }
    return edge;
  }

  /** For when random picks keep repeating: a value of the column's type that is certainly new. */
  private unusedValue(col: ColumnDef, used: Set<unknown>, generate: () => unknown): unknown {
    switch (col.dataType) {
      case 'SERIAL':
      case 'INTEGER':
      case 'BIGINT':
      case 'DECIMAL':
        return Math.floor(this.edgeOf(col, used, 0)) + 1;
      case 'DATE':
      case 'TIMESTAMP':
        return fitToType(new Date(this.edgeOf(col, used, Infinity) - 86_400_000), col.dataType);
      case 'VARCHAR':
      case 'TEXT':
        for (;;) {
          // Room for the suffix within VARCHAR(255)
          const value = `${String(generate()).slice(0, 246)}_${this.faker.string.alphanumeric(8)}`;
          if (!used.has(value)) return value;
        }
      default:
        // A BOOLEAN has two values. UNIQUE allows any number of NULLs.
        if (col.isNullable && !col.isPrimaryKey) return null;
        throw new Error(`Column "${col.name}" is unique, but a ${col.dataType} has too few values for this many rows`);
    }
  }
}

function furthest(col: ColumnDef, edge: number, value: unknown): number {
  return col.dataType === 'DATE' || col.dataType === 'TIMESTAMP' ? Math.min(edge, Date.parse(value as string)) : Math.max(edge, value as number);
}

// Kahn's algorithm — tables with no incoming FK edges go first
export function topologicalSort(
  tables: TableDef[],
  relationships: RelationshipDef[],
): TableDef[] {
  return topologicalSortTables(tables, relationships);
}

// ── Export formatters ────────────────────────────────────────────────────────

/** Quotes an identifier, doubling any quote inside it so it can't end it. */
export function quoteIdent(id: string, dialect: DbDialect): string {
  return dialect === 'mysql' ? `\`${id.replace(/`/g, '``')}\`` : `"${id.replace(/"/g, '""')}"`;
}

/** Rows in one INSERT, and in one piece of a file. MySQL refuses statements over its max_allowed_packet. */
const ROWS_AT_ONCE = 1_000;

function* inPieces<T>(rows: T[]): Generator<T[]> {
  for (let i = 0; i < rows.length; i += ROWS_AT_ONCE) yield rows.slice(i, i + ROWS_AT_ONCE);
}

/**
 * The script that inserts the rows, in pieces of whole statements, so that a
 * large one never has to be a single string. Run them in order on one connection.
 */
export function* sqlPieces(tables: TableDef[], data: GeneratedData, dialect: DbDialect = 'postgresql'): Generator<string> {
  yield `-- Generated by Relatrix ${new Date().toISOString()}\nBEGIN;\n\n`;

  for (const table of tables) {
    const rows = data.get(table.id) ?? [];
    // A table with no columns has nothing to insert: `INSERT INTO t () VALUES ()`
    // is not valid PostgreSQL
    if (rows.length === 0 || table.columns.length === 0) continue;
    const cols = table.columns.map((c) => quoteIdent(c.name, dialect)).join(', ');
    // Line breaks would end the comment and turn the rest into SQL
    let before = `-- ${table.displayName.replace(/[\r\n]+/g, ' ')}\n`;
    for (const some of inPieces(rows)) {
      const values = some.map((row) => `  (${table.columns.map((c) => sqlLiteral(row[c.name], c.dataType, dialect)).join(', ')})`);
      yield `${before}INSERT INTO ${quoteIdent(table.name, dialect)} (${cols}) VALUES\n${values.join(',\n')};\n\n`;
      before = '';
    }
  }

  const last: string[] = [];
  // PostgreSQL's counters don't notice rows that bring their own number, so
  // the next ordinary insert would repeat one. MySQL's do.
  if (dialect === 'postgresql') {
    for (const table of tables) {
      if (!data.get(table.id)?.length) continue;
      for (const c of table.columns.filter((x) => x.dataType === 'SERIAL')) {
        const [t, col] = [quoteIdent(table.name, dialect), quoteIdent(c.name, dialect)];
        const names = [t, c.name].map((n) => `'${n.replace(/'/g, "''")}'`).join(', ');
        last.push(`SELECT setval(pg_get_serial_sequence(${names}), (SELECT MAX(${col}) FROM ${t}));`);
      }
    }
  }
  yield [...last, 'COMMIT;'].join('\n');
}

export function formatSQL(tables: TableDef[], data: GeneratedData, dialect: DbDialect = 'postgresql'): string {
  return [...sqlPieces(tables, data, dialect)].join('');
}

export function* csvPieces(table: TableDef, rows: Array<Record<string, unknown>>): Generator<string> {
  yield table.columns.map((c) => c.name).join(',');
  for (const some of inPieces(rows)) {
    yield some.map((row) => `\n${table.columns.map((c) => csvValue(row[c.name])).join(',')}`).join('');
  }
}

export function formatCSV(table: TableDef, rows: Array<Record<string, unknown>>): string {
  return [...csvPieces(table, rows)].join('');
}

function csvValue(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One object with a list of rows for each table, by its name. */
export function* jsonPieces(tables: TableDef[], data: GeneratedData): Generator<string> {
  let before = '{';
  for (const table of tables) {
    yield `${before}${JSON.stringify(table.name)}:[`;
    let comma = '';
    for (const some of inPieces(data.get(table.id) ?? [])) {
      yield comma + some.map((row) => JSON.stringify(row)).join(',');
      comma = ',';
    }
    before = '],';
  }
  yield tables.length ? ']}' : '{}';
}

export function sqlLiteral(value: unknown, dataType: DataType, dialect: DbDialect): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return String(value);

  let text = value instanceof Date ? value.toISOString() : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (dialect === 'mysql') {
    // DATETIME takes neither the T nor the Z of an ISO date
    if (dataType === 'TIMESTAMP') text = text.replace('T', ' ').replace(/(\.\d+)?Z$/, '');
    // MySQL reads a backslash in a string as an escape
    text = text.replace(/\\/g, '\\\\');
  }
  return `'${text.replace(/'/g, "''")}'`;
}
