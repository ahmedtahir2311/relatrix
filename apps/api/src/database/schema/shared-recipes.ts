import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { Recipe } from '@relatrix/contracts';
import { users } from './users';

/** A recipe that anyone with an account and the link can open. */
export const sharedRecipes = pgTable('shared_recipes', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  // Random and unguessable: having it is the permission to read
  token: text('token').notNull().unique(),
  recipe: jsonb('recipe').notNull().$type<Recipe>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type SharedRecipe = typeof sharedRecipes.$inferSelect;
