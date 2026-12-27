import { readFileSync } from 'node:fs';
import { recipeSchema, type Recipe, type RecipeInput } from '@relatrix/contracts';
import { recipeRows, recipeTables, runRecipe } from '@relatrix/engine';
import { z } from 'zod';
import { connect as connectTo, dialectOf, type Database } from './database';

/** The rows of each table, by its name. */
export type SeededRows = Record<string, Array<Record<string, unknown>>>;

export interface SeedOptions {
  /** postgresql://user:password@host:5432/name, or mysql://... */
  url: string;
  /** Drop the recipe's tables first, with everything in them. */
  replace?: boolean;
  /** Allow `replace` for a database on another computer. */
  allowRemote?: boolean;
}

/**
 * Creates the tables of a recipe that are missing and fills them, for use in
 * tests. Gives back the rows, which are the same on every run.
 *
 *     const { customers } = await seed('shop.recipe.json', { url, replace: true });
 */
export async function seed(recipe: string | RecipeInput, { url, replace = false, allowRemote = false }: SeedOptions): Promise<SeededRows> {
  const address = parseAddress(url);
  if (replace && !allowRemote && !isLocal(address)) {
    throw new Error(`replace deletes tables on ${address.hostname}. Add allowRemote: true if that is what you want.`);
  }
  return fill(typeof recipe === 'string' ? readRecipe(recipe) : parseRecipe(recipe, 'This'), address, replace, connectTo);
}

export async function fill(recipe: Recipe, url: URL, replace: boolean, connect: (url: URL) => Promise<Database>): Promise<SeededRows> {
  const rows = runRecipe(recipe);
  const db = await connect(url);
  try {
    await db.run(recipeTables(recipe, db.dialect, replace ? 'replace' : 'safe'));
    try {
      for (const sql of recipeRows(rows, db.dialect)) await db.run(sql);
    } catch (err) {
      // It is one transaction, which closing the connection takes back
      throw new Error(`${(err as Error).message}\nNo rows were added. If the tables were filled before, the replace option starts over.`);
    }
  } finally {
    await db.close();
  }
  return Object.fromEntries(rows.tables.map((t) => [t.name, rows.data.get(t.id) ?? []]));
}

export function readRecipe(file: string): Recipe {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`Can't read ${file}: ${(err as Error).message}`);
  }
  return parseRecipe(json, file);
}

function parseRecipe(json: unknown, name: string): Recipe {
  const result = recipeSchema.safeParse(json);
  if (!result.success) throw new Error(`${name} is not a recipe:\n${z.prettifyError(result.error)}`);
  return result.data;
}

export function parseAddress(address: string): URL {
  // Without the address in the message: it can hold a password
  if (!URL.canParse(address)) throw new Error('The database address is not valid. It looks like postgresql://user:password@host:5432/name');
  const url = new URL(address);
  dialectOf(url);
  return url;
}

export function isLocal(url: URL): boolean {
  return ['localhost', '127.0.0.1', '[::1]', ''].includes(url.hostname);
}
