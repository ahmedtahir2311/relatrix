import { Module } from '@nestjs/common';
import { AiClientService } from './ai-client.service';
import { AiKeyService } from './ai-key.service';

@Module({ providers: [AiKeyService, AiClientService], exports: [AiKeyService, AiClientService] })
export class AiModule {}
