import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  integrationKindSchema,
  saveAiIntegrationSchema,
  saveSandboxIntegrationSchema,
  type DeletedIntegration,
  type IntegrationKind,
  type Integrations,
  type SaveAiIntegrationDto,
  type SaveSandboxIntegrationDto,
} from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { toIntegrations } from './integrations.presenter';
import { IntegrationsService } from './integrations.service';

@ApiTags('integrations')
@ApiBearerAuth('access-token')
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Get()
  @ApiOperation({ summary: 'What the user connected, and what this server has set up' })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<Integrations> {
    return toIntegrations(await this.integrations.list(user.id));
  }

  // Each save calls another server, so few a minute
  @Put('ai')
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Check an AI provider’s key, and save it encrypted' })
  async saveAi(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(saveAiIntegrationSchema)) dto: SaveAiIntegrationDto): Promise<Integrations> {
    await this.integrations.saveAi(user.id, dto);
    return this.list(user);
  }

  @Put('sandbox')
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Check a PostgreSQL server for throwaway databases, and save it encrypted' })
  async saveSandbox(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(saveSandboxIntegrationSchema)) dto: SaveSandboxIntegrationDto): Promise<Integrations> {
    await this.integrations.saveSandbox(user.id, dto);
    return this.list(user);
  }

  @Delete(':kind')
  @ApiOperation({ summary: 'Disconnect, and forget the key or password' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('kind', new ZodValidationPipe(integrationKindSchema)) kind: IntegrationKind): Promise<DeletedIntegration> {
    return this.integrations.remove(user.id, kind);
  }
}
