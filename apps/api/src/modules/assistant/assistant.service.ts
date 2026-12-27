import { BadRequestException, Injectable } from '@nestjs/common';
import { aiDraftSchema, aiSuggestionsSchema, designFromDraft, toIdentifier, type SchemaDraft, type SchemaSuggestions } from '@relatrix/contracts';
import { AiClientService, type AiKey } from '../../integrations/ai/ai-client.service';
import { IntegrationsService } from '../integrations';
import { SchemasService, toSchema } from '../schemas';
import { DRAFT_INSTRUCTIONS, SUGGEST_INSTRUCTIONS, describeSchema } from './prompts';
import { toSuggestions } from './suggestions';

@Injectable()
export class AssistantService {
  constructor(
    private readonly ai: AiClientService,
    private readonly integrations: IntegrationsService,
    private readonly schemas: SchemasService,
  ) {}

  async draft(userId: string, description: string): Promise<SchemaDraft> {
    const key = await this.key(userId);
    const draft = await this.ai.ask(key, { instructions: DRAFT_INSTRUCTIONS, input: description, answer: aiDraftSchema });
    const { design, notes } = designFromDraft(draft.tables);
    if (design.tables.length === 0) throw new BadRequestException('No tables came out of that. Say what the app keeps track of, for example “a gym with members, classes and bookings”.');
    return { provider: key.provider, name: toIdentifier(draft.name) || 'my_database', description: draft.description.trim().slice(0, 500), design, notes };
  }

  async suggest(userId: string, schemaId: string): Promise<SchemaSuggestions> {
    const schema = toSchema(await this.schemas.getFullSchema(schemaId, userId));
    if (schema.tables.length === 0) throw new BadRequestException('This schema has no tables yet, so there is nothing to look at.');
    const key = await this.key(userId);
    const answer = await this.ai.ask(key, { instructions: SUGGEST_INSTRUCTIONS, input: describeSchema(schema), answer: aiSuggestionsSchema });
    return { provider: key.provider, suggestions: toSuggestions(schema, answer) };
  }

  private async key(userId: string): Promise<AiKey> {
    const key = await this.integrations.aiKey(userId);
    if (!key) throw new BadRequestException({ code: 'AI_NOT_CONNECTED', message: 'Connect an AI service under Integrations first.' });
    return key;
  }
}
