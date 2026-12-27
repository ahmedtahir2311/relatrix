import { Module } from '@nestjs/common';
import { CryptoModule } from '../../common/security/crypto.module';
import { AiModule } from '../../integrations/ai/ai.module';
import { SandboxModule } from '../../integrations/sandbox/sandbox.module';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';

@Module({
  imports: [CryptoModule, AiModule, SandboxModule],
  providers: [IntegrationsService],
  controllers: [IntegrationsController],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
