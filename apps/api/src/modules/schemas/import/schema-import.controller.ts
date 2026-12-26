import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { importSchemaSchema, type ImportSchemaDto, type ImportSchemaResult } from '@relatrix/contracts';
import { AuthenticatedUser } from '../../../common/auth/auth.types';
import { CurrentUser } from '../../../common/auth/current-user.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { toSchema } from '../schema.presenter';
import { SchemaImportService } from './schema-import.service';

// Not in SchemasController, which has no rate limit: this one connects to a database
@ApiTags('schemas')
@ApiBearerAuth('access-token')
@Controller('schemas/import')
export class SchemaImportController {
  constructor(private readonly importer: SchemaImportService) {}

  @Post()
  @ApiOperation({ summary: "Create a schema from the tables in a connection's database" })
  async import(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(importSchemaSchema)) dto: ImportSchemaDto,
  ): Promise<ImportSchemaResult> {
    const { schema, notes } = await this.importer.import(user.id, dto);
    return { schema: toSchema(schema), notes };
  }
}
