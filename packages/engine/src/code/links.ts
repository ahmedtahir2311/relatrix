import type { OnDeleteAction } from '@relatrix/contracts';
import type { ColumnDef, Design, RelationshipDef, TableDef } from '../types';

export interface Ends {
  child: TableDef;
  parent: TableDef;
  from: ColumnDef;
  to: ColumnDef;
}

/** A link that models can express: to a column that is unique on its own. */
export function endsOf(design: Design, r: RelationshipDef): Ends | undefined {
  const child = design.tables.find((t) => t.id === r.sourceTableId);
  const parent = design.tables.find((t) => t.id === r.targetTableId);
  const from = child?.columns.find((c) => c.id === r.sourceColumnId);
  const to = parent?.columns.find((c) => c.id === r.targetColumnId);
  return child && parent && from && to && isSingle(parent, to) ? { child, parent, from, to } : undefined;
}

/** Whether no two rows can share a value of this column. */
export function isSingle(table: TableDef, c: ColumnDef): boolean {
  return c.isUnique || (c.isPrimaryKey && table.columns.filter((x) => x.isPrimaryKey).length === 1);
}

/** The links of a design, at most one for each column: a model has one field for it. */
export function linksOf(design: Design): Array<Ends & { onDelete: OnDeleteAction }> {
  const linked = new Set<string>();
  return design.relationships.flatMap((r) => {
    const ends = endsOf(design, r);
    if (!ends || linked.has(ends.from.id)) return [];
    linked.add(ends.from.id);
    return [{ ...ends, onDelete: r.onDelete ?? 'NO_ACTION' }];
  });
}

export const keysOf = (table: TableDef): ColumnDef[] => table.columns.filter((c) => c.isPrimaryKey);

/** What a link is called on the child: customer_id → customer. */
export const linkName = ({ from, parent }: Ends): string => from.name.replace(/_?id$/i, '') || parent.name;
