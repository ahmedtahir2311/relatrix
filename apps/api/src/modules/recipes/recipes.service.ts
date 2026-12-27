import { randomBytes } from 'crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { MAX_SEED_FILE_ROWS, recipeSchema, type Recipe, type RecipeFile, type RecipeFilesDto } from '@relatrix/contracts';
import { FactError, copyRecipe, drizzleFiles, planGeneration, prismaFiles, recipeDesign, runRecipe } from '@relatrix/engine';
import { DrizzleService } from '../../database/drizzle.service';
import { sharedRecipes, type SharedRecipe } from '../../database/schema';
import { SchemasService } from '../schemas';
import type { FullSchemaRow } from '../schemas';

@Injectable()
export class RecipesService {
  constructor(
    private readonly db: DrizzleService,
    private readonly schemas: SchemasService,
  ) {}

  async share(userId: string, recipe: Recipe): Promise<SharedRecipe> {
    const [row] = await this.db.db.insert(sharedRecipes).values({ userId, recipe, token: randomBytes(24).toString('base64url') }).returning();
    return row;
  }

  async find(token: string): Promise<SharedRecipe> {
    const [row] = await this.db.db.select().from(sharedRecipes).where(eq(sharedRecipes.token, token)).limit(1);
    if (!row) throw new NotFoundException('This link does not work. It may have been switched off.');
    // Saved by an older version, it may lack settings that have a default now
    return { ...row, recipe: recipeSchema.parse(row.recipe) };
  }

  async copy(userId: string, token: string): Promise<{ schema: FullSchemaRow; recipe: Recipe }> {
    const recipe = copyRecipe((await this.find(token)).recipe);
    return { schema: await this.schemas.createWith(userId, recipe.design), recipe };
  }

  /** Switches the link off. */
  async remove(userId: string, token: string): Promise<{ id: string }> {
    const [row] = await this.db.db
      .delete(sharedRecipes)
      .where(and(eq(sharedRecipes.token, token), eq(sharedRecipes.userId, userId)))
      .returning({ id: sharedRecipes.id });
    if (!row) throw new NotFoundException('Link not found');
    return row;
  }

  files({ recipe, format, dialect }: RecipeFilesDto): RecipeFile[] {
    const design = recipeDesign(recipe);
    try {
      const { counts } = planGeneration(design, {
        rows: Object.fromEntries(design.tables.map((t) => [t.id, recipe.rows[t.name] ?? 0])),
        realistic: recipe.realistic,
        facts: recipe.facts,
        today: new Date(recipe.today),
      });
      // Seed files hold every row, and are written while the client waits
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      const rows = total <= MAX_SEED_FILE_ROWS ? runRecipe(recipe) : undefined;
      return (format === 'prisma' ? prismaFiles : drizzleFiles)(design, dialect, rows);
    } catch (err) {
      if (err instanceof FactError) throw new BadRequestException(err.message);
      throw err;
    }
  }
}
