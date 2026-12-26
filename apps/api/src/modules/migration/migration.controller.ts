import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { MigrationService } from './migration.service';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  compareSchemaSchema,
  createMigrationJobSchema,
  listMigrationJobsQuerySchema,
  previewMigrationSchema,
  updateDatabaseSchema,
  type CompareSchemaDto,
  type CreateMigrationJobDto,
  type MigrationJob,
  type MigrationPreview,
  type PaginationQueryDto,
  type PreviewMigrationDto,
  type SchemaComparison,
  type UpdateDatabaseDto,
} from '@relatrix/contracts';
import { Paginated } from '../../common/paginated';
import { toMigrationJob } from './migration.presenter';

@ApiTags('migration')
@ApiBearerAuth('access-token')
@Controller('migration')
export class MigrationController {
  constructor(private readonly migration: MigrationService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate DDL SQL for a schema without creating a job (dialect must be specified)' })
  preview(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(previewMigrationSchema)) dto: PreviewMigrationDto,
  ): Promise<MigrationPreview> {
    return this.migration.preview(user.id, dto);
  }

  @Post('compare')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List what differs between a schema and a database, or a kept version of it' })
  compare(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(compareSchemaSchema)) dto: CompareSchemaDto,
  ): Promise<SchemaComparison> {
    return this.migration.compare(user.id, dto);
  }

  @Post('update')
  @ApiOperation({ summary: 'Change the tables of a database to match the schema, after comparing them' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateDatabaseSchema)) dto: UpdateDatabaseDto,
  ): Promise<MigrationJob> {
    return toMigrationJob(await this.migration.update(user.id, dto));
  }

  @Post('jobs')
  @ApiOperation({ summary: 'Create a migration job — SQL_FILE stores the DDL, DIRECT_APPLY also executes it' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createMigrationJobSchema)) dto: CreateMigrationJobDto,
  ): Promise<MigrationJob> {
    return toMigrationJob(await this.migration.create(user.id, dto));
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List migration jobs (paginated, newest first)' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listMigrationJobsQuerySchema)) query: PaginationQueryDto,
  ): Promise<Paginated<MigrationJob>> {
    return (await this.migration.list(user.id, query.offset, query.limit)).map(toMigrationJob);
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'Get a migration job (download the SQL from exportInfo.downloadUrl)' })
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<MigrationJob> {
    return toMigrationJob(await this.migration.getOne(id, user.id));
  }

  @Get('jobs/:id/download')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Download the generated SQL file' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const info = await this.migration.getExport(id, user.id);
    if (!info?.sql) {
      res.status(404).json({ success: false, error: { code: 'NOT_READY', message: 'SQL not available' } });
      return;
    }
    res.setHeader('Content-Type', 'application/sql');
    res.setHeader('Content-Disposition', `attachment; filename="${info.fileName}"`);
    res.send(info.sql);
  }
}
