import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createAccessKeySchema,
  paginationQuerySchema,
  type AccessKey,
  type AccessLogEntry,
  type CreateAccessKeyDto,
  type CreatedAccessKey,
  type DeletedResponse,
  type PaginationQueryDto,
} from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { ConfirmedEmail } from '../../common/auth/confirmed-email.decorator';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Paginated } from '../../common/paginated';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { toAccessKey, toAccessLogEntry } from './access-keys.presenter';
import { AccessKeysService } from './access-keys.service';

@ApiTags('access-keys')
@ApiBearerAuth('access-token')
@Controller('access-keys')
export class AccessKeysController {
  constructor(private readonly keys: AccessKeysService) {}

  @Get()
  @ApiOperation({ summary: 'The keys that programs use, and what each may do' })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<AccessKey[]> {
    return (await this.keys.list(user.id)).map(toAccessKey);
  }

  @Post()
  @ConfirmedEmail()
  @ApiOperation({ summary: 'Make a key. It is shown in this answer only' })
  async create(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(createAccessKeySchema)) dto: CreateAccessKeyDto): Promise<CreatedAccessKey> {
    const { key, view } = await this.keys.create(user.id, dto);
    return { ...toAccessKey(view), key };
  }

  @Get('log')
  @ApiOperation({ summary: 'What the keys were used for in the last 90 days (paginated, newest first)' })
  async log(@CurrentUser() user: AuthenticatedUser, @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQueryDto): Promise<Paginated<AccessLogEntry>> {
    return (await this.keys.log(user.id, query.offset, query.limit)).map(toAccessLogEntry);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a key. It stops working at once' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<DeletedResponse> {
    return this.keys.remove(id, user.id);
  }
}
