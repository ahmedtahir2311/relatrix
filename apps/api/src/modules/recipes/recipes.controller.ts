import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  recipeFilesSchema,
  shareRecipeSchema,
  type CopiedRecipe,
  type DeletedResponse,
  type RecipeFile,
  type RecipeFilesDto,
  type SharedRecipe,
  type ShareRecipeDto,
} from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { ConfirmedEmail } from '../../common/auth/confirmed-email.decorator';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { toSchema } from '../schemas';
import { toSharedRecipe } from './recipes.presenter';
import { RecipesService } from './recipes.service';

@ApiTags('recipes')
@ApiBearerAuth('access-token')
@Controller('recipes')
export class RecipesController {
  constructor(private readonly recipes: RecipesService) {}

  @Post()
  @ConfirmedEmail()
  @ApiOperation({ summary: 'Share a recipe with a link' })
  async share(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(shareRecipeSchema)) dto: ShareRecipeDto,
  ): Promise<SharedRecipe> {
    return toSharedRecipe(await this.recipes.share(user.id, dto.recipe), user.id);
  }

  @Post('files')
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Prisma or Drizzle files for a recipe. Seed files only for small ones' })
  files(@Body(new ZodValidationPipe(recipeFilesSchema)) dto: RecipeFilesDto): RecipeFile[] {
    return this.recipes.files(dto);
  }

  @Get(':token')
  @ApiOperation({ summary: 'Open a shared recipe. Anyone signed in who has the link can' })
  async open(@CurrentUser() user: AuthenticatedUser, @Param('token') token: string): Promise<SharedRecipe> {
    return toSharedRecipe(await this.recipes.find(token), user.id);
  }

  @Post(':token/copy')
  @ApiOperation({ summary: 'Make a schema of your own from a shared recipe' })
  async copy(@CurrentUser() user: AuthenticatedUser, @Param('token') token: string): Promise<CopiedRecipe> {
    const { schema, recipe } = await this.recipes.copy(user.id, token);
    return { schema: toSchema(schema), recipe };
  }

  @Delete(':token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Switch the link off' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('token') token: string): Promise<DeletedResponse> {
    return this.recipes.remove(user.id, token);
  }
}
