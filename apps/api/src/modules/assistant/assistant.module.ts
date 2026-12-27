import { Module } from '@nestjs/common';
import { AiModule } from '../../integrations/ai/ai.module';
import { IntegrationsModule } from '../integrations';
import { SchemasModule } from '../schemas';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [AiModule, IntegrationsModule, SchemasModule],
  providers: [AssistantService],
  controllers: [AssistantController],
})
export class AssistantModule {}
