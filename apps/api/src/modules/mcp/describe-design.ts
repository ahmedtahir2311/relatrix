import type { Schema } from '@relatrix/contracts';

/** A design as an assistant needs it: by name, and without what is only for the canvas. */
export function describeDesign(schema: Schema) {
  const names = new Map(schema.tables.flatMap((t) => t.columns.map((c) => [c.id, `${t.name}.${c.name}`] as const)));
  const links = new Map(schema.relationships.map((r) => [r.sourceColumnId, { column: names.get(r.targetColumnId), onDelete: r.onDelete }]));
  return {
    id: schema.id,
    name: schema.name,
    description: schema.description ?? undefined,
    tables: schema.tables.map((t) => ({
      name: t.name,
      columns: [...t.columns].sort((a, b) => a.position - b.position).map((c) => ({
        name: c.name,
        type: c.dataType,
        primaryKey: c.isPrimaryKey || undefined,
        required: !c.isNullable || undefined,
        unique: c.isUnique || undefined,
        default: c.defaultValue ?? undefined,
        references: links.get(c.id),
        fakeData: c.fakerProvider ?? undefined,
      })),
    })),
  };
}
