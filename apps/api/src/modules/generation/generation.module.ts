import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TargetDbModule } from '../../integrations/target-db/target-db.module';
import { AuthModule } from '../auth';
import { GENERATION_QUEUE } from './generation.queue';
import { GenerationGateway } from './generation.gateway';
import { GenerationProcessor } from './generation.processor';
import { GenerationService } from './generation.service';
import { GenerationController } from './generation.controller';

@Module({
  imports: [
    BullModule.registerQueue({ name: GENERATION_QUEUE }),
    TargetDbModule, // DIRECT_SEED writes rows into the user's database
    AuthModule, // AccessTokenVerifier for WebSocket auth
  ],
  providers: [GenerationGateway, GenerationProcessor, GenerationService],
  controllers: [GenerationController],
})
export class GenerationModule {}
