import { Faker, allLocales, base, en, type LocaleDefinition } from '@faker-js/faker';
import type { DataType, DbDialect, RelationshipType } from '@relatrix/contracts';
import { fitToType } from './fit-to-type';
import { valueFromNamePattern, callFakerProvider } from './provider-map';
import { keyLinks, limitsOf, linksToEarlier, makePairsUnique, pickParents } from './parents';
import { addUp, arrangeDates, arrangeLines, matchStatus, type Draft } from './realism';
import { topologicalSortTables } from '../../../common/utils/topological-sort';

// Mirror of the Drizzle column/table/relationship types (loose — no DB import needed)
export interface ColumnDef {
  id: string;
  name: string;
  dataType: DataType;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  isForeignKey: boolean;
  defaultValue: string | null;
  fakerProvider: string | null;
  position: number;
}

export interface TableDef {
  id: string;
  name: string;
  displayName: string;
  columns: ColumnDef[];
}

export interface RelationshipDef {
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  relationshipType?: RelationshipType;
  minCardinality?: number;
  maxCardinality?: number;
}

export type GeneratedData = Map<string, Array<Record<string, unknown>>>;

/** The locale, its language, then English for whatever those leave out. */
function localeChain(locale: string): LocaleDefinition[] {
  const all = allLocales as Record<string, LocaleDefinition | undefined>;
  const chain = [all[locale], all[locale.split('_')[0]], en, base];
  return chain.filter((l, i): l is LocaleDefinition => l !== undefined && chain.indexOf(l) === i);
}

interface ParentPicks {
  table: TableDef;
  rows: Array<Record<string, unknown>>;
  /** The column of the parent that the foreign key repeats. */
  target: string;
  picks: number[];
}

export class FakerEngine {
  private readonly faker: Faker;
  private readonly realistic: boolean;
  private readonly now: number;
  private readonly drafts = new Map<string, Draft[]>();

  /**
   * realistic: rows that agree with each other (see realism.ts). Without it,
   * every value is made on its own. The same seed gives the same rows for a day.
   */
  constructor(seed?: number, locale = 'en', options: { realistic?: boolean; now?: Date } = {}) {
    this.realistic = options.realistic ?? false;
    this.now = Math.floor((options.now ?? new Date()).getTime() / 86_400_000) * 86_400_000;
    this.faker = new Faker({ locale: localeChain(locale) });
    if (seed !== undefined) this.faker.seed(seed);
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
    if (this.realistic) addUp(this.faker, sorted, relationships, generatedData, this.drafts);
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
      picked.set(link.sourceColumnId, { table: parent, rows, target: target.name, picks });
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
    const drafts = rows.map((row, i): Draft => {
      const own = [...parents].map(([columnId, p]) => ({ columnId, index: p.picks[i], draft: this.drafts.get(p.table.id)?.[p.picks[i]] }));
      return {
        row,
        parents: new Map(own.map((p) => [p.columnId, p.index])),
        from: Math.max(-Infinity, ...own.map((p) => p.draft?.from ?? -Infinity)),
        until: Math.min(Infinity, ...own.map((p) => p.draft?.until ?? Infinity)),
      };
    });

    arrangeDates(this.faker, table, drafts, this.now);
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
        tracked.add(value);
        return value;
      }
    }
    const value = this.unusedValue(col, tracked, generate);
    tracked.add(value);
    return value;
  }

  /** For when random picks keep repeating: a value of the column's type that is certainly new. */
  private unusedValue(col: ColumnDef, used: Set<unknown>, generate: () => unknown): unknown {
    switch (col.dataType) {
      case 'SERIAL':
      case 'INTEGER':
      case 'BIGINT':
      case 'DECIMAL': {
        let max = 0;
        for (const n of used) max = Math.max(max, n as number);
        return Math.floor(max) + 1;
      }
      case 'DATE':
      case 'TIMESTAMP': {
        let earliest = Infinity;
        for (const d of used) earliest = Math.min(earliest, Date.parse(d as string));
        return fitToType(new Date(earliest - 86_400_000), col.dataType);
      }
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

// Kahn's algorithm — tables with no incoming FK edges go first
export function topologicalSort(
  tables: TableDef[],
  relationships: RelationshipDef[],
): TableDef[] {
  return topologicalSortTables(tables, relationships);
}

// ── Export formatters ────────────────────────────────────────────────────────

/** Quotes an identifier, doubling any quote inside it so it can't end it. */
function quoteIdent(id: string, dialect: DbDialect): string {
  return dialect === 'mysql' ? `\`${id.replace(/`/g, '``')}\`` : `"${id.replace(/"/g, '""')}"`;
}

export function formatSQL(tables: TableDef[], data: GeneratedData, dialect: DbDialect = 'postgresql'): string {
  const parts = [`-- Generated by Relatrix ${new Date().toISOString()}`, 'BEGIN;', ''];

  for (const table of tables) {
    const rows = data.get(table.id) ?? [];
    // A table with no columns has nothing to insert: `INSERT INTO t () VALUES ()`
    // is not valid PostgreSQL
    if (rows.length === 0 || table.columns.length === 0) continue;
    const cols = table.columns.map((c) => quoteIdent(c.name, dialect)).join(', ');
    const valueLines = rows
      .map((row) => {
        const vals = table.columns.map((c) => sqlLiteral(row[c.name], c.dataType, dialect));
        return `  (${vals.join(', ')})`;
      })
      .join(',\n');
    // Line breaks would end the comment and turn the rest into SQL
    parts.push(`-- ${table.displayName.replace(/[\r\n]+/g, ' ')}`);
    parts.push(`INSERT INTO ${quoteIdent(table.name, dialect)} (${cols}) VALUES`);
    parts.push(valueLines + ';');
    parts.push('');
  }

  parts.push('COMMIT;');
  return parts.join('\n');
}

export function formatCSV(table: TableDef, rows: Array<Record<string, unknown>>): string {
  const header = table.columns.map((c) => c.name).join(',');
  const dataLines = rows.map((row) =>
    table.columns
      .map((c) => {
        const v = row[c.name];
        if (v === null || v === undefined) return '';
        const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
        return s.includes(',') || s.includes('"') || s.includes('\n')
          ? `"${s.replace(/"/g, '""')}"`
          : s;
      })
      .join(','),
  );
  return [header, ...dataLines].join('\n');
}

function sqlLiteral(value: unknown, dataType: DataType, dialect: DbDialect): string {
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
