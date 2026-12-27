import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SandboxModule } from '../../integrations/sandbox/sandbox.module';
import { ConnectionsModule } from '../connections';
import { IntegrationsModule } from '../integrations';
import { SchemasModule } from '../schemas';
import { LabController } from './lab.controller';
import { LabProcessor, LiveProcessor } from './lab.processor';
import { LAB_QUEUE, LIVE_QUEUE } from './lab.queue';
import { LabService } from './lab.service';

@Module({
  imports: [BullModule.registerQueue({ name: LAB_QUEUE }, { name: LIVE_QUEUE }), SandboxModule, IntegrationsModule, ConnectionsModule, SchemasModule],
  providers: [LabService, LabProcessor, LiveProcessor],
  controllers: [LabController],
})
export class LabModule {}
