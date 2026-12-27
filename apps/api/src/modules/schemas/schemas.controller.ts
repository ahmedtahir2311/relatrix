import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchemasService } from './schemas.service';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  createColumnSchema,
  createRelationshipSchema,
  createSchemaSchema,
  createTableSchema,
  querySchemasSchema,
  replaceSchemaSchema,
  schemaCodeSchema,
  updateColumnSchema,
  updateRelationshipSchema,
  updateSchemaSchema,
  updateTableSchema,
  type CreateColumnDto,
  type CreateRelationshipDto,
  type CreateSchemaDto,
  type CreateTableDto,
  type DeletedResponse,
  type QuerySchemasDto,
  type RecipeFile,
  type ReplaceSchemaDto,
  type Schema,
  type SchemaCodeDto,
  type SchemaSummary,
  type UpdateColumnDto,
  type UpdateRelationshipDto,
  type UpdateSchemaDto,
  type UpdateTableDto,
  type ValidationResult,
} from '@relatrix/contracts';
import { Paginated } from '../../common/paginated';
import { toSchema, toSchemaSummary } from './schema.presenter';

@SkipThrottle()
@ApiTags('schemas')
@ApiBearerAuth('access-token')
@Controller('schemas')
export class SchemasController {
  constructor(private readonly schemas: SchemasService) {}

  // ── Schema CRUD ────────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'List schemas (paginated)' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(querySchemasSchema)) query: QuerySchemasDto,
  ): Promise<Paginated<SchemaSummary>> {
    return (await this.schemas.list(user.id, query)).map(toSchemaSummary);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new schema' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createSchemaSchema)) dto: CreateSchemaDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.create(user.id, dto));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a full schema with tables, columns, and relationships' })
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<Schema> {
    return toSchema(await this.schemas.getFullSchema(id, user.id));
  }

  @Get(':id/code')
  @ApiOperation({ summary: 'The design as model files, DBML or a Mermaid diagram' })
  code(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(schemaCodeSchema)) query: SchemaCodeDto,
  ): Promise<RecipeFile[]> {
    return this.schemas.code(id, user.id, query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Partially update a schema (name, description)' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateSchemaSchema)) dto: UpdateSchemaDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.update(id, user.id, dto));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Full replace — used by auto-save to sync entire schema state' })
  async replace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(replaceSchemaSchema)) dto: ReplaceSchemaDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.replace(id, user.id, dto));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a schema' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<DeletedResponse> {
    return this.schemas.delete(id, user.id);
  }

  @Post(':id/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate schema structure and return issues' })
  validate(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<ValidationResult> {
    return this.schemas.validate(id, user.id);
  }

  // ── Tables ─────────────────────────────────────────────────────────────────

  @Post(':id/tables')
  @ApiOperation({ summary: 'Add a table to a schema' })
  async addTable(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Body(new ZodValidationPipe(createTableSchema)) dto: CreateTableDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.addTable(schemaId, user.id, dto));
  }

  @Patch(':id/tables/:tableId')
  @ApiOperation({ summary: 'Update a table' })
  async updateTable(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @Body(new ZodValidationPipe(updateTableSchema)) dto: UpdateTableDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.updateTable(schemaId, tableId, user.id, dto));
  }

  @Delete(':id/tables/:tableId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a table (cascades columns and relationships)' })
  async deleteTable(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ): Promise<Schema> {
    return toSchema(await this.schemas.deleteTable(schemaId, tableId, user.id));
  }

  // ── Columns ────────────────────────────────────────────────────────────────

  @Post(':id/columns')
  @ApiOperation({ summary: 'Add a column to a table' })
  async addColumn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Body(new ZodValidationPipe(createColumnSchema)) dto: CreateColumnDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.addColumn(schemaId, user.id, dto));
  }

  @Patch(':id/columns/:columnId')
  @ApiOperation({ summary: 'Update a column' })
  async updateColumn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Param('columnId', ParseUUIDPipe) columnId: string,
    @Body(new ZodValidationPipe(updateColumnSchema)) dto: UpdateColumnDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.updateColumn(schemaId, columnId, user.id, dto));
  }

  @Delete(':id/columns/:columnId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a column' })
  async deleteColumn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Param('columnId', ParseUUIDPipe) columnId: string,
  ): Promise<Schema> {
    return toSchema(await this.schemas.deleteColumn(schemaId, columnId, user.id));
  }

  // ── Relationships ──────────────────────────────────────────────────────────

  @Post(':id/relationships')
  @ApiOperation({ summary: 'Add a relationship between tables' })
  async addRelationship(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Body(new ZodValidationPipe(createRelationshipSchema)) dto: CreateRelationshipDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.addRelationship(schemaId, user.id, dto));
  }

  @Patch(':id/relationships/:relId')
  @ApiOperation({ summary: 'Update a relationship' })
  async updateRelationship(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Param('relId', ParseUUIDPipe) relId: string,
    @Body(new ZodValidationPipe(updateRelationshipSchema)) dto: UpdateRelationshipDto,
  ): Promise<Schema> {
    return toSchema(await this.schemas.updateRelationship(schemaId, relId, user.id, dto));
  }

  @Delete(':id/relationships/:relId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a relationship' })
  async deleteRelationship(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) schemaId: string,
    @Param('relId', ParseUUIDPipe) relId: string,
  ): Promise<Schema> {
    return toSchema(await this.schemas.deleteRelationship(schemaId, relId, user.id));
  }
}
