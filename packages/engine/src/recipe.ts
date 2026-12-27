import { randomUuid, type DbDialect, type Fact, type NewId, type Recipe } from '@relatrix/contracts';
import { sqlPieces } from './generate/engine';
import { generate, type Generated } from './generate/run';
import { buildSQL } from './sql';
import type { Design } from './types';

/** A design in a recipe leaves out what has its default. */
export function recipeDesign(recipe: Recipe): Design {
  return {
    tables: recipe.design.tables.map((t) => ({ ...t, columns: t.columns.map((c) => ({ ...c, defaultValue: c.defaultValue ?? null })) })),
    relationships: recipe.design.relationships,
  };
}

/** The same recipe with IDs of its own, so that a copy is a schema of its own. */
export function copyRecipe(recipe: Recipe, newId: NewId = randomUuid): Recipe {
  const ids = new Map<string, string>();
  const swap = (id: string): string => {
    if (!ids.has(id)) ids.set(id, newId());
    return ids.get(id)!;
  };
  return {
    ...recipe,
    design: {
      ...recipe.design,
      tables: recipe.design.tables.map((t) => ({ ...t, id: swap(t.id), columns: t.columns.map((c) => ({ ...c, id: swap(c.id) })) })),
      relationships: recipe.design.relationships.map((r) => ({
        ...r,
        id: swap(r.id),
        sourceTableId: swap(r.sourceTableId),
        sourceColumnId: swap(r.sourceColumnId),
        targetTableId: swap(r.targetTableId),
        targetColumnId: swap(r.targetColumnId),
      })),
    },
    facts: recipe.facts.map((f) => ({
      ...f,
      ...('tableId' in f && { tableId: swap(f.tableId) }),
      ...('columnId' in f && { columnId: swap(f.columnId) }),
      ...('linkColumnId' in f && { linkColumnId: swap(f.linkColumnId) }),
      ...('amountColumnId' in f && { amountColumnId: f.amountColumnId && swap(f.amountColumnId) }),
    }) as Fact),
  };
}

/** The rows of a recipe. They are the same every time, on every computer. */
export function runRecipe(recipe: Recipe): Generated {
  const design = recipeDesign(recipe);
  return generate(design, {
    rows: Object.fromEntries(design.tables.map((t) => [t.id, recipe.rows[t.name] ?? 0])),
    seed: recipe.seed,
    locale: recipe.locale,
    today: new Date(`${recipe.today}T00:00:00Z`),
    realistic: recipe.realistic,
    difficult: recipe.difficult,
    facts: recipe.facts,
  });
}

/** SQL that creates the tables. `replace` drops them first. */
export function recipeTables(recipe: Recipe, dialect: DbDialect, mode: 'safe' | 'replace'): string {
  const { tables, relationships } = recipeDesign(recipe);
  return buildSQL(tables, relationships, { mode, schemaName: recipe.design.name, dialect });
}

/** SQL that adds the rows, in pieces to run in order on one connection. */
export function recipeRows({ tables, data }: Generated, dialect: DbDialect): Iterable<string> {
  return sqlPieces(tables, data, dialect);
}
