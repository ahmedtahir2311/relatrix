import { MANY_CHILDREN, type DataType } from './common';
import { type NewId } from './ids';
import { layoutModules } from './layout';
import type { ReplaceSchemaRequest } from './schemas';

// Designs as short text, for the ones that come with Relatrix.

/**
 * Table → its columns, one on a line or with `;` between them. A column is its
 * name, its type, then any of:
 *
 * - `!` after the type: required. `pk`, `unique`, `=default`
 * - `->customers.id`: a foreign key. `1..5`: children per parent, any number if
 *   left out. `cascade`: goes with its parent
 * - last, what its values are: `list:a,b`, `fake:company.name`, or a rule such
 *   as `via:order_id` (packages/engine/src/generate/column-rules.ts)
 */
export type TableLines = Record<string, string>;

export interface ModuleText {
  name: string;
  tables: TableLines;
}

export type Design = Pick<ReplaceSchemaRequest, 'tables' | 'relationships'>;

export const TABLE_COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899'];
const MODULE_COLORS = [...TABLE_COLORS, '#84cc16', '#ef4444'];

const PROVIDER = / (?:fake:|(?=(?:list|via|within|match|sum|avg|count):))(.+)$/;

interface ColumnText {
  name: string;
  type: string;
  flags: string[];
  provider: string | null;
  target?: string;
}

function readColumn(text: string): ColumnText {
  const provider = PROVIDER.exec(text)?.[1] ?? null;
  const [name, type, ...flags] = text.replace(PROVIDER, '').split(/\s+/);
  return { name, type, flags, provider, target: flags.find((f) => f.startsWith('->'))?.slice(2) };
}

/** Tables with new IDs. Each module has a colour and a place of its own; the tables of a single one differ. */
export function buildDesign(modules: ModuleText[], newId: NewId): Design {
  const columnIds = new Map<string, string>();
  const read = modules.flatMap(({ tables }, module) =>
    Object.entries(tables).map(([name, lines]) => {
      const columns = lines.split(/[\n;]/).map((l) => l.trim()).filter(Boolean).map(readColumn);
      return { id: newId(), name, module, columns };
    }),
  );
  for (const t of read) for (const c of t.columns) columnIds.set(`${t.name}.${c.name}`, newId());
  const tableIds = new Map(read.map((t) => [t.name, t.id]));

  const relationships: Design['relationships'] = [];
  const tables = read.map(({ id: tableId, name, module, columns }, index) => ({
    id: tableId,
    name,
    displayName: tableLabel(name),
    color: modules.length > 1 ? MODULE_COLORS[module % MODULE_COLORS.length] : TABLE_COLORS[index % TABLE_COLORS.length],
    columns: columns.map(({ name: column, type, flags, provider, target }, position) => {
      const id = columnIds.get(`${name}.${column}`)!;
      const isPrimaryKey = flags.includes('pk');
      const isUnique = flags.includes('unique');
      const isNullable = !isPrimaryKey && !type.endsWith('!');
      if (target) {
        const range = flags.find((f) => /^\d+\.\.\d+$/.test(f))?.split('..').map(Number);
        relationships.push({
          id: newId(),
          sourceTableId: tableId,
          sourceColumnId: id,
          targetTableId: tableIds.get(target.split('.')[0])!,
          targetColumnId: columnIds.get(target)!,
          relationshipType: isUnique ? 'ONE_TO_ONE' : 'ONE_TO_MANY',
          minCardinality: range?.[0] ?? 0,
          maxCardinality: range?.[1] ?? (isUnique ? 1 : MANY_CHILDREN),
          onDelete: flags.includes('cascade') ? 'CASCADE' : isNullable && !range ? 'SET_NULL' : 'RESTRICT',
        });
      }
      return {
        id,
        name: column,
        dataType: type.replace('!', '') as DataType,
        isPrimaryKey,
        isNullable,
        isUnique,
        isForeignKey: target !== undefined,
        defaultValue: flags.find((f) => f.startsWith('='))?.slice(1) ?? null,
        fakerProvider: provider,
        position,
      };
    }),
  }));
  return { tables: layoutModules(tables, relationships, read.map((t) => t.module)), relationships };
}

/** order_items → Order items */
export function tableLabel(name: string): string {
  const words = name.replace(/_/g, ' ');
  return words[0].toUpperCase() + words.slice(1);
}
