import { applySuggestion, fakeDataFor, findColumns, toIdentifier, type AiSuggestions, type Schema, type SuggestedChange, type Suggestion } from '@relatrix/contracts';
import { isUnclear } from './prompts';

const MAX_SUGGESTIONS = 20;
const MAX_REASON = 300;

interface Candidate {
  title: string;
  reason: string;
  change: SuggestedChange;
}

/** What an AI suggested, without what doesn't fit this schema or is already in it. */
export function toSuggestions(schema: Schema, answer: AiSuggestions): Suggestion[] {
  const candidates: Candidate[] = [
    ...answer.primaryKeys.map(({ table, columns, reason }) => ({ title: `Make ${columns.join(' and ')} the key of ${table}`, reason, change: { kind: 'primary_key' as const, table, columns } })),
    ...answer.relationships.map(({ table, column, references, reason }) => ({ title: `Connect ${table}.${column} to ${references.table}`, reason, change: { kind: 'relationship' as const, table, column, references } })),
    ...answer.tables.map(({ table, reason }) => ({ title: `Add a table: ${toIdentifier(table.name)}`, reason, change: { kind: 'table' as const, table } })),
    ...answer.columns.map(({ table, column, reason }) => ({ title: `Add ${toIdentifier(column.name)} to ${table}`, reason, change: { kind: 'column' as const, table, column } })),
    ...answer.unique.map(({ table, column, reason }) => ({ title: `Make ${table}.${column} unique`, reason, change: { kind: 'unique' as const, table, column } })),
    ...answer.fakeData.flatMap(({ table, column, reason, ...from }) => {
      const found = findColumns(schema, table, [column])?.columns[0];
      const provider = found && isUnclear(found) ? fakeDataFor(found, from) : null;
      return provider ? [{ title: `Fitting fake data for ${table}.${column}`, reason, change: { kind: 'fake_data' as const, table, column, provider } }] : [];
    }),
  ].filter(({ change }) => applySuggestion(schema, change) !== null);

  const seen = new Set<string>();
  return [...candidates, ...indexes(schema, answer.indexes)]
    .filter(({ title }) => !seen.has(title) && seen.add(title))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ title, reason, change }, i) => ({ id: String(i + 1), title, reason: reason.trim().slice(0, MAX_REASON), change }));
}

function indexes(schema: Schema, asked: AiSuggestions['indexes']): Candidate[] {
  return asked.flatMap(({ table: tableName, columns: names, reason }) => {
    const found = findColumns(schema, tableName, names);
    if (!found) return [];
    const { table, columns } = found;
    const [first] = columns;
    const firstIsIndexed = first.isUnique || first.isForeignKey || (first.isPrimaryKey && table.columns.find((c) => c.isPrimaryKey) === first);
    if ((columns.length === 1 && firstIsIndexed) || columns.some((c) => c.dataType === 'JSON')) return [];
    // Written here from names that are in the schema: nothing the AI wrote is SQL
    const q = (name: string): string => `"${name.replace(/"/g, '""')}"`;
    const name = `idx_${table.name}_${columns.map((c) => c.name).join('_')}`.slice(0, 63);
    const sql = `CREATE INDEX ${q(name)} ON ${q(table.name)} (${columns.map((c) => q(c.name)).join(', ')});`;
    return [{ title: `Index ${table.name} by ${columns.map((c) => c.name).join(', ')}`, reason, change: { kind: 'index', table: table.name, columns: columns.map((c) => c.name), sql } }];
  });
}
