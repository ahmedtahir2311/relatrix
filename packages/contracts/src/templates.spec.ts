import { describe, expect, it } from 'vitest';
import { canReference } from './common';
import { layoutTables } from './layout';
import { startGenerationSchema } from './generation';
import { startLabRunSchema } from './lab';
import { recipeSchema } from './recipes';
import { compareSchemaSchema, updateDatabaseSchema } from './migration';
import { createSchemaSchema, replaceSchemaSchema } from './schemas';
import { MAX_PROVIDER_LENGTH } from './schemas';
import { SCHEMA_TEMPLATES, buildTemplate, templateModules, type SchemaTemplate } from './templates';

describe.each(Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[])('template %s', (name) => {
  const design = buildTemplate(name);

  it('is a design the API accepts', () => {
    const saved = replaceSchemaSchema.parse({ name, ...design });
    expect(saved.tables.length).toBeGreaterThanOrEqual(30);
    for (const c of saved.tables.flatMap((t) => t.columns)) expect(c.fakerProvider?.length ?? 0).toBeLessThanOrEqual(MAX_PROVIDER_LENGTH);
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

  it('says which module each table is in, once', () => {
    expect(templateModules(name).flatMap((m) => m.tables)).toEqual(design.tables.map((t) => t.name));
  });

  it('puts no table on top of another', () => {
    const height = (t: (typeof design.tables)[number]): number => 110 + t.columns.length * 34;
    for (const [i, a] of design.tables.entries()) {
      for (const b of design.tables.slice(i + 1)) {
        const apart = Math.abs(a.positionX! - b.positionX!) >= 340 || a.positionY! + height(a) <= b.positionY! || b.positionY! + height(b) <= a.positionY!;
        expect([a.name, b.name, apart]).toEqual([a.name, b.name, true]);
      }
    }
  });

  it('gives new IDs each time', () => {
    expect(buildTemplate(name).tables[0].id).not.toBe(design.tables[0].id);
  });
});

it('a new schema can name a template, but only one that exists', () => {
  expect(createSchemaSchema.parse({ name: 'x', template: 'erp' }).template).toBe('erp');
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

describe('facts, recipes and lab runs', () => {
  const id = '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f';
  const accepts = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: object): boolean => schema.safeParse(value).success;

  it('facts need realistic rows, without difficult ones', () => {
    const facts = [{ type: 'missing_day', tableId: id }];
    expect(accepts(startGenerationSchema, { schemaId: id, facts })).toBe(true);
    expect(accepts(startGenerationSchema, { schemaId: id, facts, realistic: false })).toBe(false);
    expect(accepts(startGenerationSchema, { schemaId: id, facts, difficult: 5 })).toBe(false);
    expect(accepts(startGenerationSchema, { schemaId: id, facts: Array(11).fill(facts[0]) })).toBe(false);
  });

  it('a rehearsal starts from one thing', () => {
    const run = (extra: object) => accepts(startLabRunSchema, { kind: 'rehearsal', schemaId: id, ...extra });
    expect([run({ connectionId: id }), run({ versionId: id }), run({}), run({ connectionId: id, versionId: id })]).toEqual([true, true, false, false]);
  });

  it('a live run has limits', () => {
    const run = (extra: object) => accepts(startLabRunSchema, { kind: 'live', schemaId: id, connectionId: id, ...extra });
    expect([run({}), run({ minutes: 61 }), run({ rowsPerMinute: 601 }), run({ speed: 5 })]).toEqual([true, false, false, false]);
  });

  it('the setting that names a tenant cannot hold SQL', () => {
    const run = (settingName: string) => accepts(startLabRunSchema, { kind: 'tenants', schemaId: id, tenantTableId: id, settingName });
    expect([run('app.tenant_id'), run("x', true); DROP"), run('tenant')]).toEqual([true, false, false]);
  });

  it('a recipe says which day it is for', () => {
    const recipe = { relatrix: 1, design: { name: 'x', tables: [], relationships: [] }, rows: {}, seed: 1 };
    expect(accepts(recipeSchema, recipe)).toBe(false);
    expect(accepts(recipeSchema, { ...recipe, today: '2026-06-15' })).toBe(true);
    expect(accepts(recipeSchema, { ...recipe, today: 'today' })).toBe(false);
  });
});
