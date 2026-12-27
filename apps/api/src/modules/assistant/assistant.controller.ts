import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { draftSchemaSchema, suggestSchema, type DraftSchemaDto, type SchemaDraft, type SchemaSuggestions, type SuggestDto } from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { toSchemaDraft, toSchemaSuggestions } from './assistant.presenter';
import { AssistantService } from './assistant.service';

/** What an AI service does for the user, on their own key. Neither route saves anything. */
@ApiTags('assistant')
@ApiBearerAuth('access-token')
@Controller('assistant')
// Every call costs the user money, and holds a connection for up to three minutes
@Throttle({ global: { ttl: 60_000, limit: 10 } })
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('draft')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Draft the tables of a database from a description' })
  async draft(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(draftSchemaSchema)) dto: DraftSchemaDto): Promise<SchemaDraft> {
    return toSchemaDraft(await this.assistant.draft(user.id, dto.description));
  }

  @Post('suggest')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suggest what a schema is missing: tables, keys, indexes and fitting fake data' })
  async suggest(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(suggestSchema)) dto: SuggestDto): Promise<SchemaSuggestions> {
    return toSchemaSuggestions(await this.assistant.suggest(user.id, dto.schemaId));
  }
}
