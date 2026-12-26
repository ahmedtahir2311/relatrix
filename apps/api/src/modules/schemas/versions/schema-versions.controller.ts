import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { saveVersionSchema, type SaveVersionDto, type Schema, type SchemaVersion } from '@relatrix/contracts';
import { AuthenticatedUser } from '../../../common/auth/auth.types';
import { CurrentUser } from '../../../common/auth/current-user.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { toSchema, toSchemaVersion } from '../schema.presenter';
import { SchemaVersionsService } from './schema-versions.service';

@ApiTags('schemas')
@ApiBearerAuth('access-token')
@Controller('schemas/:id/versions')
export class SchemaVersionsController {
  constructor(private readonly versions: SchemaVersionsService) {}

  @Get()
  @ApiOperation({ summary: 'List the kept versions of a schema, newest first' })
  async list(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<SchemaVersion[]> {
    return (await this.versions.list(id, user.id)).map(toSchemaVersion);
  }

  @Post()
  @ApiOperation({ summary: 'Keep the schema as it is now' })
  async save(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(saveVersionSchema)) dto: SaveVersionDto,
  ): Promise<SchemaVersion> {
    return toSchemaVersion(await this.versions.keep(id, user.id, { reason: 'saved', label: dto.label }));
  }

  @Post(':versionId/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Go back to a version. The current design is kept as a version first.' })
  async restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ): Promise<Schema> {
    return toSchema(await this.versions.restore(id, versionId, user.id));
  }
}
