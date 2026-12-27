import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { listLabRunsQuerySchema, startLabRunSchema, type LabInfo, type LabRun, type ListLabRunsDto, type StartLabRunDto } from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Paginated } from '../../common/paginated';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { toLabRun } from './lab.presenter';
import { LabService } from './lab.service';

@ApiTags('lab')
@ApiBearerAuth('access-token')
@Controller('lab')
export class LabController {
  constructor(private readonly lab: LabService) {}

  @Get()
  @ApiOperation({ summary: 'What this user can run' })
  info(@CurrentUser() user: AuthenticatedUser): Promise<LabInfo> {
    return this.lab.info(user.id);
  }

  @Post('runs')
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Start a rehearsal, a query test, a tenant check or a live run' })
  async start(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(startLabRunSchema)) dto: StartLabRunDto): Promise<LabRun> {
    return toLabRun(await this.lab.start(user.id, dto));
  }

  @Get('runs')
  @ApiOperation({ summary: 'List runs (paginated, newest first)' })
  async list(@CurrentUser() user: AuthenticatedUser, @Query(new ZodValidationPipe(listLabRunsQuerySchema)) query: ListLabRunsDto): Promise<Paginated<LabRun>> {
    return (await this.lab.list(user.id, query)).map(toLabRun);
  }

  @Get('runs/:id')
  @ApiOperation({ summary: 'Get a run, with its progress and its report' })
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<LabRun> {
    return toLabRun(await this.lab.getOne(id, user.id));
  }

  @Post('runs/:id/stop')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop a run' })
  async stop(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<LabRun> {
    return toLabRun(await this.lab.stop(id, user.id));
  }

  @Post('runs/:id/rewind')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Take the rows of a live run out of the database again' })
  async rewind(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<LabRun> {
    return toLabRun(await this.lab.rewind(id, user.id));
  }
}
