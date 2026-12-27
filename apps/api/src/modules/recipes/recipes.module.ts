import { Module } from '@nestjs/common';
import { SchemasModule } from '../schemas';
import { RecipesController } from './recipes.controller';
import { RecipesService } from './recipes.service';

@Module({
  imports: [SchemasModule],
  providers: [RecipesService],
  controllers: [RecipesController],
})
export class RecipesModule {}
