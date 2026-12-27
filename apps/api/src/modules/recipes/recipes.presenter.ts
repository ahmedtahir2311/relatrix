import type { SharedRecipe } from '@relatrix/contracts';
import type { SharedRecipe as SharedRecipeRow } from '../../database/schema';
import { toIso } from '../../common/utils/dates';

/** Says whether it is the reader's own, not whose it is. */
export function toSharedRecipe(row: SharedRecipeRow, readerId: string): SharedRecipe {
  return { token: row.token, recipe: row.recipe, isMine: row.userId === readerId, createdAt: toIso(row.createdAt) };
}
