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
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConnectionsService } from './connections.service';
import { ConfirmedEmail } from '../../common/auth/confirmed-email.decorator';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  createConnectionSchema,
  executeQuerySchema,
  probeConnectionSchema,
  updateConnectionSchema,
  type CreateConnectionDto,
  type ExecuteQueryDto,
  type ProbeConnectionDto,
  type UpdateConnectionDto,
  type ConnectionCredentials,
  type DbConnection,
  type DeletedResponse,
  type QueryResult,
  type TestConnectionResult,
} from '@relatrix/contracts';
import { Paginated } from '../../common/paginated';
import { toDbConnection } from './connection.presenter';

@ApiTags('connections')
@ApiBearerAuth('access-token')
@Controller('connections')
export class ConnectionsController {
  constructor(private readonly connections: ConnectionsService) {}

  @Get()
  @ApiOperation({ summary: 'List all saved DB connections for the current user' })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<Paginated<DbConnection>> {
    return (await this.connections.list(user.id)).map(toDbConnection);
  }

  @Post()
  @ConfirmedEmail()
  @ApiOperation({ summary: 'Save a new DB connection (password is encrypted at rest)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createConnectionSchema)) dto: CreateConnectionDto,
  ): Promise<DbConnection> {
    return toDbConnection(await this.connections.create(user.id, dto));
  }

  @Post('probe')
  @ConfirmedEmail()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Test raw credentials without creating a connection record' })
  probe(
    @CurrentUser() _user: AuthenticatedUser,
    @Body(new ZodValidationPipe(probeConnectionSchema)) dto: ProbeConnectionDto,
  ): Promise<TestConnectionResult> {
    return this.connections.probe(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a DB connection; any credential change resets status to untested' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateConnectionSchema)) dto: UpdateConnectionDto,
  ): Promise<DbConnection> {
    return toDbConnection(await this.connections.update(id, user.id, dto));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a DB connection' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<DeletedResponse> {
    return this.connections.delete(id, user.id);
  }

  @Post(':id/execute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Execute a SQL query against a saved connection' })
  executeQuery(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(executeQuerySchema)) dto: ExecuteQueryDto,
  ): Promise<QueryResult> {
    return this.connections.executeQuery(id, user.id, dto.sql);
  }

  @Get(':id/credentials')
  @Throttle({ sensitive: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Reveal decrypted password for a saved connection' })
  revealCredentials(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ConnectionCredentials> {
    return this.connections.revealCredentials(id, user.id);
  }

  @Post(':id/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Test a DB connection (5s timeout); persists status in DB' })
  test(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<TestConnectionResult> {
    return this.connections.test(id, user.id);
  }
}
