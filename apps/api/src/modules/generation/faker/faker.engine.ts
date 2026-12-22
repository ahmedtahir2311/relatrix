import { Faker, en } from '@faker-js/faker';
import { valueFromNamePattern, callFakerProvider } from './provider-map';
import { topologicalSortTables } from '../../../common/utils/topological-sort';

// Mirror of the Drizzle column/table/relationship types (loose — no DB import needed)
export interface ColumnDef {
  id: string;
  name: string;
  dataType: 'VARCHAR' | 'TEXT' | 'INTEGER' | 'BIGINT' | 'DECIMAL' | 'BOOLEAN' | 'TIMESTAMP' | 'DATE' | 'UUID' | 'SERIAL' | 'JSON';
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
}

export type GeneratedData = Map<string, Array<Record<string, unknown>>>;

export class FakerEngine {
  private readonly faker: Faker;

  constructor(seed?: number) {
    this.faker = new Faker({ locale: [en] });
    if (seed !== undefined) this.faker.seed(seed);
  }

  generateTable(
    table: TableDef,
    count: number,
    allTables: Map<string, TableDef>,
    generatedData: GeneratedData,
    relationships: RelationshipDef[],
  ): Array<Record<string, unknown>> {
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
        row[col.name] = this.generateValue(col, i, fkMappings, allTables, generatedData, usedValues);
      }

      rows.push(row);
    }

    return rows;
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
      return this.ensureUnique(col, () => callFakerProvider(this.faker, col.fakerProvider!), usedValues);
    }

    // 4. PK with UUID type
    if (col.isPrimaryKey && col.dataType === 'UUID') {
      return this.faker.string.uuid();
    }

    // 5. PK with integer type
    if (col.isPrimaryKey) {
      return rowIndex + 1;
    }

    // 6. Name pattern match
    const patternValue = valueFromNamePattern(this.faker, col.name);
    if (patternValue !== null) {
      return col.isUnique
        ? this.ensureUnique(col, () => valueFromNamePattern(this.faker, col.name) as unknown, usedValues)
        : patternValue;
    }

    // 7. Data-type fallback
    return this.ensureUnique(col, () => this.fallbackByType(col), usedValues);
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
    // After 20 retries, append a suffix to guarantee uniqueness
    const value = `${generate()}_${this.faker.string.alphanumeric(4)}`;
    tracked.add(value);
    return value;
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

/** Quotes an identifier, doubling any " inside it so it can't end the quote. */
function quoteIdent(id: string): string {
  return `"${id.replace(/"/g, '""')}"`;
}

export function formatSQL(tables: TableDef[], data: GeneratedData): string {
  const parts = [`-- Generated by Relatrix ${new Date().toISOString()}`, 'BEGIN;', ''];

  for (const table of tables) {
    const rows = data.get(table.id) ?? [];
    // A table with no columns has nothing to insert: `INSERT INTO t () VALUES ()`
    // is not valid PostgreSQL
    if (rows.length === 0 || table.columns.length === 0) continue;
    const cols = table.columns.map((c) => quoteIdent(c.name)).join(', ');
    const valueLines = rows
      .map((row) => {
        const vals = table.columns.map((c) => sqlLiteral(row[c.name]));
        return `  (${vals.join(', ')})`;
      })
      .join(',\n');
    // Line breaks would end the comment and turn the rest into SQL
    parts.push(`-- ${table.displayName.replace(/[\r\n]+/g, ' ')}`);
    parts.push(`INSERT INTO ${quoteIdent(table.name)} (${cols}) VALUES`);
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

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return String(value);
  if (value instanceof Date) return `'${value.toISOString()}'`;
  if (typeof value === 'object') return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
  return `'${String(value).replace(/'/g, "''")}'`;
}
