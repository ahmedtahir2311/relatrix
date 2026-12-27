import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AuthModule } from '../auth';
import { ConnectionsModule } from '../connections';
import { FilesModule } from '../../integrations/files/files.module';
import { GENERATION_QUEUE } from './generation.queue';
import { GenerationGateway } from './generation.gateway';
import { GenerationProcessor } from './generation.processor';
import { GenerationRunner } from './generation.runner';
import { GenerationService } from './generation.service';
import { GenerationController } from './generation.controller';

@Module({
  imports: [
    BullModule.registerQueue({ name: GENERATION_QUEUE }),
    ConnectionsModule, // DIRECT_SEED writes rows into the user's database
    FilesModule, // the exports
    AuthModule, // AccessTokenVerifier for WebSocket auth
  ],
  providers: [GenerationGateway, GenerationRunner, GenerationProcessor, GenerationService],
  controllers: [GenerationController],
  exports: [GenerationService],
})
export class GenerationModule {}
