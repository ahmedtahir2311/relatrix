import type { ColumnDef, Design, TableDef } from './types';
import { topologicalSort } from './generate/engine';
import { q } from './sql/postgres.builder';

/**
 * SQL that makes a filled PostgreSQL database `factor` times as big, without
 * sending the rows: every row is copied, and so are its links, so each copy of
 * a customer has copies of its own orders. Give each call its own `step`.
 *
 * Run it with triggers off (session_replication_role = replica): a copy comes
 * before its parent does.
 */
export function multiplySql(design: Design, factor: number, step: number): string[] {
  if (factor <= 1) return [];
  const columns = new Map(design.tables.flatMap((t) => t.columns.map((c) => [c.id, { table: t, column: c }] as const)));
  const parents = new Map(design.relationships.map((r) => [r.sourceColumnId, r.targetColumnId]));
  const rootOf = (id: string, seen = new Set<string>()): string => (parents.has(id) && !seen.has(id) ? rootOf(parents.get(id)!, seen.add(id)) : id);

  // Children first: they go by the range of their parent's keys before it grows
  return topologicalSort(design.tables, design.relationships).reverse().filter((t) => t.columns.length > 0).map((t) => {
    const values = t.columns.map((c) => {
      const root = columns.get(rootOf(c.id)) ?? { table: t, column: c };
      return copyOf(c, root, step);
    });
    return `INSERT INTO ${q(t.name)} (${t.columns.map((c) => q(c.name)).join(', ')})\nSELECT ${values.join(', ')}\nFROM ${q(t.name)} AS s CROSS JOIN generate_series(1, ${factor - 1}) AS k;`;
  });
}

/** A value of copy k. A link becomes what its key becomes. */
function copyOf(c: ColumnDef, root: { table: TableDef; column: ColumnDef }, step: number): string {
  const value = `s.${q(c.name)}`;
  const isKey = root.column.isPrimaryKey || root.column.isUnique || root.column.dataType === 'SERIAL';
  if (!isKey) return value;
  // How far apart copies have to be
  const span = `(SELECT MAX(${q(root.column.name)}) FROM ${q(root.table.name)})`;
  switch (root.column.dataType) {
    case 'SERIAL':
    case 'INTEGER':
    case 'BIGINT':
      return `${value} + k * ${span}`;
    case 'DECIMAL':
      return `${value} + k * CEIL(${span})`;
    case 'UUID':
      return `md5(${value}::text || '.${step}.' || k)::uuid`;
    case 'VARCHAR':
    case 'TEXT':
      return `left(${value}, 230) || '~${step}.' || k`;
    case 'DATE':
    case 'TIMESTAMP':
      return `${value} - k * (${span} - (SELECT MIN(${q(root.column.name)}) FROM ${q(root.table.name)}) + ${root.column.dataType === 'DATE' ? '1' : "INTERVAL '1 day'"})`;
    default:
      return root.column.isPrimaryKey ? value : 'NULL';
  }
}
