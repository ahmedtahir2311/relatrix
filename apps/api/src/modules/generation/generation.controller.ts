import { pipeline } from 'stream/promises';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { exportFileName } from './csv-zip';
import { GenerationService } from './generation.service';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  listGenerationJobsQuerySchema,
  startGenerationSchema,
  type CancelGenerationResponse,
  type DeletedResponse,
  type GenerationEstimate,
  type GenerationJob,
  type GenerationReport,
  type PaginationQueryDto,
  type StartGenerationDto,
} from '@relatrix/contracts';
import { Paginated } from '../../common/paginated';
import { toGenerationJob, toGenerationReport } from './generation.presenter';

const CONTENT_TYPES = { SQL: 'application/sql', JSON: 'application/json', CSV: 'application/zip' } as const;

@ApiTags('generation')
@ApiBearerAuth('access-token')
@Controller('generation')
export class GenerationController {
  private readonly logger = new Logger(GenerationController.name);

  constructor(private readonly generation: GenerationService) {}

  @Post('estimate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Estimate row count and duration without running a job' })
  estimate(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(startGenerationSchema)) dto: StartGenerationDto,
  ): Promise<GenerationEstimate> {
    return this.generation.estimate(user.id, dto);
  }

  @Post('start')
  @ApiOperation({ summary: 'Create and enqueue a generation job' })
  async start(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(startGenerationSchema)) dto: StartGenerationDto,
  ): Promise<GenerationJob> {
    return toGenerationJob(await this.generation.start(user.id, dto));
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List generation jobs (paginated, newest first)' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listGenerationJobsQuerySchema)) query: PaginationQueryDto,
  ): Promise<Paginated<GenerationJob>> {
    return (await this.generation.list(user.id, query.offset, query.limit)).map(toGenerationJob);
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'Get a generation job (download the export from exportInfo.downloadUrl)' })
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<GenerationJob> {
    return toGenerationJob(await this.generation.getOne(id, user.id));
  }

  @Delete('jobs/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a pending job or acknowledge a completed/failed one' })
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<CancelGenerationResponse> {
    return this.generation.cancel(id, user.id);
  }

  @Delete('jobs/:id/record')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a job with its export and report; a running one stops first' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<DeletedResponse> {
    return this.generation.remove(id, user.id);
  }

  @Get('jobs/:id/report')
  @ApiOperation({ summary: 'What the rows of a job contain: an answer key, difficult rows, and rows to refuse' })
  async report(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<GenerationReport> {
    return toGenerationReport(await this.generation.getReport(id, user.id));
  }

  @Get('jobs/:id/export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Download the generated export file' })
  async export(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const found = await this.generation.openExport(id, user.id);
    if (!found) {
      res.status(404).json({ success: false, error: { code: 'NOT_READY', message: 'There is no file for this job' } });
      return;
    }
    const { info, file } = found;
    if (info.format === 'DIRECT_SEED' || !file) {
      res.json({ format: info.format, summary: info.directSeed ?? {} });
      return;
    }
    res.setHeader('Content-Type', CONTENT_TYPES[info.format]);
    res.setHeader('Content-Disposition', `attachment; filename="${exportFileName(info.fileName)}"`);
    // Once it is on its way, all that is left for an error is to break off
    await pipeline(file, res).catch((err: Error) => this.logger.warn(`Download of job ${id} broke off: ${err.message}`));
  }
}
