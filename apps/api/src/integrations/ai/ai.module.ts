import { Module } from '@nestjs/common';
import { AiKeyService } from './ai-key.service';

@Module({ providers: [AiKeyService], exports: [AiKeyService] })
export class AiModule {}
