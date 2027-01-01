import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  integrationKindSchema,
  reportCrashSchema,
  saveAiIntegrationSchema,
  saveEmailIntegrationSchema,
  saveErrorsIntegrationSchema,
  saveSandboxIntegrationSchema,
  type DeletedIntegration,
  type IntegrationKind,
  type Integrations,
  type ReportCrashDto,
  type SaveAiIntegrationDto,
  type SaveEmailIntegrationDto,
  type SaveErrorsIntegrationDto,
  type SaveSandboxIntegrationDto,
} from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { ConfirmedEmail } from '../../common/auth/confirmed-email.decorator';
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
  @ConfirmedEmail()
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Check an AI provider’s key, and save it encrypted' })
  async saveAi(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(saveAiIntegrationSchema)) dto: SaveAiIntegrationDto): Promise<Integrations> {
    await this.integrations.saveAi(user.id, dto);
    return this.list(user);
  }

  @Put('sandbox')
  @ConfirmedEmail()
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Check a PostgreSQL server for throwaway databases, and save it encrypted' })
  async saveSandbox(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(saveSandboxIntegrationSchema)) dto: SaveSandboxIntegrationDto): Promise<Integrations> {
    await this.integrations.saveSandbox(user.id, dto);
    return this.list(user);
  }

  @Put('email')
  @ConfirmedEmail()
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Send the user a test email through their mail server, and save it encrypted' })
  async saveEmail(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(saveEmailIntegrationSchema)) dto: SaveEmailIntegrationDto): Promise<Integrations> {
    await this.integrations.saveEmail(user.id, dto);
    return this.list(user);
  }

  @Put('errors')
  @ConfirmedEmail()
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Send a test event to a Sentry project, and save its DSN encrypted' })
  async saveErrors(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(saveErrorsIntegrationSchema)) dto: SaveErrorsIntegrationDto): Promise<Integrations> {
    await this.integrations.saveErrors(user.id, dto);
    return this.list(user);
  }

  @Post('errors/reports')
  @HttpCode(202)
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Pass a crash in the browser on to the Sentry project the user connected' })
  reportCrash(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(reportCrashSchema)) dto: ReportCrashDto): { ok: true } {
    void this.integrations.reportCrash(user.id, dto);
    return { ok: true };
  }

  @Delete(':kind')
  @ApiOperation({ summary: 'Disconnect, and forget the key or password' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('kind', new ZodValidationPipe(integrationKindSchema)) kind: IntegrationKind): Promise<DeletedIntegration> {
    return this.integrations.remove(user.id, kind);
  }
}
