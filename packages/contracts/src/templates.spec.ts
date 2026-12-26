import { describe, expect, it } from 'vitest';
import { canReference } from './common';
import { layoutTables } from './layout';
import { compareSchemaSchema, updateDatabaseSchema } from './migration';
import { createSchemaSchema, replaceSchemaSchema } from './schemas';
import { SCHEMA_TEMPLATES, buildTemplate, type SchemaTemplate } from './templates';

describe.each(Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[])('template %s', (name) => {
  const design = buildTemplate(name);

  it('is a design the API accepts', () => {
    const saved = replaceSchemaSchema.parse({ name, ...design });
    expect(saved.tables.length).toBeGreaterThan(3);
    // The editor and the API both limit it to 100
    for (const c of saved.tables.flatMap((t) => t.columns)) expect(c.fakerProvider?.length ?? 0).toBeLessThanOrEqual(100);
    for (const t of saved.tables) expect(t.columns.some((c) => c.isPrimaryKey)).toBe(true);
  });

  it('has a relationship for every foreign key, between types that fit', () => {
    const columns = new Map(design.tables.flatMap((t) => t.columns.map((c) => [c.id, { ...c, tableId: t.id }])));
    const foreignKeys = [...columns.values()].filter((c) => c.isForeignKey).map((c) => c.id);
    expect(design.relationships.map((r) => r.sourceColumnId).sort()).toEqual(foreignKeys.sort());
    for (const r of design.relationships) {
      const [from, to] = [columns.get(r.sourceColumnId)!, columns.get(r.targetColumnId)!];
      expect([from.tableId, to.tableId]).toEqual([r.sourceTableId, r.targetTableId]);
      expect(canReference(from.dataType!, to.dataType!)).toBe(true);
      expect(to.isPrimaryKey).toBe(true);
    }
  });

  it('gives new IDs each time', () => {
    expect(buildTemplate(name).tables[0].id).not.toBe(design.tables[0].id);
  });
});

it('a new schema can name a template, but only one that exists', () => {
  expect(createSchemaSchema.parse({ name: 'x', template: 'shop' }).template).toBe('shop');
  expect(createSchemaSchema.safeParse({ name: 'x', template: 'bank' }).success).toBe(false);
});

describe('layoutTables', () => {
  const box = (id: string) => ({ id, columns: [1, 2] });

  it('puts a table to the right of what it references, and nothing on top of anything', () => {
    const placed = layoutTables([box('items'), box('orders'), box('users'), box('tags')], [
      { sourceTableId: 'items', targetTableId: 'orders' },
      { sourceTableId: 'orders', targetTableId: 'users' },
    ]);
    const x = Object.fromEntries(placed.map((t) => [t.id, t.positionX]));
    expect(x.users).toBeLessThan(x.orders);
    expect(x.orders).toBeLessThan(x.items);
    expect(new Set(placed.map((t) => `${t.positionX},${t.positionY}`)).size).toBe(4);
  });

  it('copes with tables that reference each other, themselves or nothing known', () => {
    const placed = layoutTables([box('a'), box('b')], [
      { sourceTableId: 'a', targetTableId: 'b' },
      { sourceTableId: 'b', targetTableId: 'a' },
      { sourceTableId: 'a', targetTableId: 'a' },
      { sourceTableId: 'a', targetTableId: 'gone' },
    ]);
    for (const t of placed) expect(Number.isFinite(t.positionX + t.positionY)).toBe(true);
  });
});

describe('comparing and updating', () => {
  const id = '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f';
  it('compares with one thing at a time', () => {
    const ok = (extra: object) => compareSchemaSchema.safeParse({ schemaId: id, ...extra }).success;
    expect([ok({ connectionId: id }), ok({ versionId: id }), ok({}), ok({ connectionId: id, versionId: id })]).toEqual([true, true, false, false]);
  });
  it('never allows data loss by default', () => {
    expect(updateDatabaseSchema.parse({ schemaId: id, connectionId: id, fingerprint: 'x' }).allowDataLoss).toBe(false);
  });
});
