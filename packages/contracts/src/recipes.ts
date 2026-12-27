import { z } from 'zod';
import { DB_DIALECTS } from './common';
import { MAX_FACTS, factSchema } from './facts';
import { GENERATION_LOCALES, MAX_ROWS_PER_TABLE, type GenerationLocale } from './generation';
import { replaceSchemaSchema, type Schema } from './schemas';

/**
 * Everything needed to make the same database again, in one file to keep in a
 * repository. The relatrix command reads it without asking the API.
 */
export const recipeSchema = z.object({
  /** The version of this format. */
  relatrix: z.literal(1),
  /** The schema's version when the recipe was made. */
  version: z.number().int().min(1).default(1),
  design: replaceSchemaSchema,
  /** Table name → rows. */
  rows: z.record(z.string(), z.number().int().min(0).max(MAX_ROWS_PER_TABLE)),
  seed: z.number().int(),
  locale: z.enum(Object.keys(GENERATION_LOCALES) as GenerationLocale[]).default('en'),
  /** The day the rows are made for. Without it, dates would move along with the calendar. */
  today: z.iso.date(),
  realistic: z.boolean().default(true),
  difficult: z.number().int().min(0).max(100).default(0),
  facts: z.array(factSchema).max(MAX_FACTS).default([]),
});
export type RecipeInput = z.input<typeof recipeSchema>;
export type Recipe = z.output<typeof recipeSchema>;

/** Body of POST /recipes: shares a recipe with a link. */
export const shareRecipeSchema = z.object({ recipe: recipeSchema });
export type ShareRecipeRequest = z.input<typeof shareRecipeSchema>;
export type ShareRecipeDto = z.output<typeof shareRecipeSchema>;

export const CODE_FORMATS = ['prisma', 'drizzle', 'typeorm', 'sqlalchemy', 'django', 'laravel', 'dbml', 'mermaid'] as const;
export type CodeFormat = (typeof CODE_FORMATS)[number];

/** Query of GET /schemas/:id/code. */
export const schemaCodeSchema = z.object({ format: z.enum(CODE_FORMATS), dialect: z.enum(DB_DIALECTS).default('postgresql') });
export type SchemaCodeRequest = z.input<typeof schemaCodeSchema>;
export type SchemaCodeDto = z.output<typeof schemaCodeSchema>;

/** Most rows in all for which seed files are written; they hold every row. */
export const MAX_SEED_FILE_ROWS = 5_000;

/** Body of POST /recipes/files. */
export const recipeFilesSchema = z.object({
  recipe: recipeSchema,
  /** Only these two get a seed file. */
  format: z.enum(['prisma', 'drizzle']),
  dialect: z.enum(DB_DIALECTS).default('postgresql'),
});
export type RecipeFilesRequest = z.input<typeof recipeFilesSchema>;
export type RecipeFilesDto = z.output<typeof recipeFilesSchema>;

export interface RecipeFile {
  name: string;
  content: string;
}

/** POST /recipes/:token/copy: a schema of the user's own, and the settings with its IDs. */
export interface CopiedRecipe {
  schema: Schema;
  recipe: Recipe;
}

/** GET /recipes/:token, for anyone who is signed in and has the link. */
export interface SharedRecipe {
  /** Unguessable; the link is /recipes/<token>. */
  token: string;
  recipe: Recipe;
  isMine: boolean;
  createdAt: string;
}
