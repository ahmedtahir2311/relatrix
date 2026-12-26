import {
  MAX_ROWS_PER_TABLE,
  SQL_IDENTIFIER,
  layoutTables,
  randomUuid,
  type DataType,
  type NewId,
  type ReplaceSchemaDto,
} from '@relatrix/contracts';
import type { DbSnapshot } from '../../../integrations/target-db/db-snapshot';

const COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16', '#ef4444'];

type Design = Pick<ReplaceSchemaDto, 'tables' | 'relationships'>;

/** A design of the tables in a database, and notes on what it could not take over. */
export function designFromDatabase(database: DbSnapshot, newId: NewId = randomUuid): Design & { notes: string[] } {
  const notes: string[] = [];
  const usable = (name: string): boolean => name.length <= 63 && SQL_IDENTIFIER.test(name);

  const badTables = database.tables.filter((t) => !usable(t.name)).map((t) => t.name);
  if (badTables.length > 0) notes.push(`Skipped, because a design only allows letters, digits and underscores in names: ${badTables.join(', ')}.`);

  const kept = database.tables.filter((t) => usable(t.name));
  const columnIds = new Map<string, string>();
  const at = (table: string, column: string): string => JSON.stringify([table, column]);

  const tables = kept.map((t, index) => {
    const skipped = t.columns.filter((c) => c.generated || !usable(c.name)).map((c) => c.name);
    if (skipped.length > 0) notes.push(`${t.name}: skipped ${skipped.join(', ')} (calculated by the database, or a name a design does not allow).`);
    const columns = t.columns.filter((c) => !skipped.includes(c.name));

    const unknown = columns.filter((c) => c.dataTypes.length === 0);
    if (unknown.length > 0) notes.push(`${t.name}: ${unknown.map((c) => `${c.name} (${c.type})`).join(', ')} became TEXT. The database keeps its own type.`);
    const short = columns.filter((c) => c.dataTypes[0] === 'VARCHAR' && Number(/\((\d+)\)/.exec(c.type)?.[1] ?? 255) < 255);
    if (short.length > 0) notes.push(`${t.name}: ${short.map((c) => `${c.name} (${c.type})`).join(', ')} is shorter than VARCHAR in a design, so generated text may not fit.`);
    const bigNumbers = columns.filter((c) => c.autoIncrement && c.dataTypes[0] === 'BIGINT');
    if (bigNumbers.length > 0) notes.push(`${t.name}.${bigNumbers[0].name} numbers itself, which a BIGINT in a design does not. It still does in this database.`);
    const composite = t.uniques.filter((k) => k.columns.length > 1);
    if (composite.length > 0) notes.push(`${t.name}: unique across several columns (${composite.map((k) => k.columns.join(' + ')).join('; ')}) is not in the design.`);

    const primary = t.primaryKey?.columns ?? [];
    return {
      id: newId(),
      name: t.name,
      displayName: label(t.name),
      color: COLORS[index % COLORS.length],
      columns: columns.map((c, position) => {
        const id = newId();
        columnIds.set(at(t.name, c.name), id);
        const isPrimaryKey = primary.includes(c.name);
        const tooLong = (c.defaultValue?.length ?? 0) > 500;
        return {
          id,
          name: c.name,
          dataType: c.dataTypes[0] ?? ('TEXT' as DataType),
          isPrimaryKey,
          isNullable: c.isNullable,
          isUnique: !isPrimaryKey && t.uniques.some((k) => k.columns.length === 1 && k.columns[0] === c.name),
          isForeignKey: false,
          defaultValue: tooLong ? null : c.defaultValue,
          fakerProvider: null,
          position,
        };
      }),
    };
  });

  const byName = new Map(tables.map((t) => [t.name, t]));
  const relationships: ReplaceSchemaDto['relationships'] = [];
  const seen = new Set<string>();
  for (const t of kept) {
    for (const fk of t.foreignKeys) {
      if (fk.columns.length > 1) {
        notes.push(`${t.name}: the link to ${fk.refTable} over several columns (${fk.columns.join(' + ')}) is not in the design.`);
        continue;
      }
      const sourceColumnId = columnIds.get(at(t.name, fk.columns[0]));
      const targetColumnId = columnIds.get(at(fk.refTable, fk.refColumns[0]));
      const key = `${sourceColumnId} ${targetColumnId}`;
      if (!sourceColumnId || !targetColumnId || seen.has(key)) continue;
      seen.add(key);
      const source = byName.get(t.name)!;
      const column = source.columns.find((c) => c.id === sourceColumnId)!;
      column.isForeignKey = true;
      const single = column.isUnique || (column.isPrimaryKey && t.primaryKey?.columns.length === 1);
      relationships.push({
        id: newId(),
        sourceTableId: source.id,
        sourceColumnId,
        targetTableId: byName.get(fk.refTable)!.id,
        targetColumnId,
        relationshipType: single ? 'ONE_TO_ONE' : 'ONE_TO_MANY',
        minCardinality: 0,
        // A database doesn't say how many children are normal
        maxCardinality: single ? 1 : MAX_ROWS_PER_TABLE,
        onDelete: fk.onDelete,
      });
    }
  }

  return { tables: layoutTables(tables, relationships), relationships, notes };
}

/** order_items → Order items */
function label(name: string): string {
  const words = name.replace(/_+/g, ' ').trim() || name;
  return words[0].toUpperCase() + words.slice(1);
}
