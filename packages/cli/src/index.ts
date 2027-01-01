import { connect } from './database';
import { fill, isLocal, parseAddress, parseRecipe, readRecipe } from './seed';

// The types here go to npm as they are, so they use nothing from our other packages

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
 * tests. Takes the path of the recipe, or what is in it. Gives back the rows,
 * which are the same on every run.
 *
 *     const { customers } = await seed('shop.recipe.json', { url, replace: true });
 */
export async function seed(recipe: string | object, { url, replace = false, allowRemote = false }: SeedOptions): Promise<SeededRows> {
  const address = parseAddress(url);
  if (replace && !allowRemote && !isLocal(address)) {
    throw new Error(`replace deletes tables on ${address.hostname}. Add allowRemote: true if that is what you want.`);
  }
  return fill(typeof recipe === 'string' ? readRecipe(recipe) : parseRecipe(recipe, 'This'), address, replace, connect);
}
