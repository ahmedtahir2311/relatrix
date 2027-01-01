import { Module } from '@nestjs/common';
import { CryptoModule } from '../../common/security/crypto.module';
import { AiModule } from '../../integrations/ai/ai.module';
import { EmailModule } from '../../integrations/email/email.module';
import { SandboxModule } from '../../integrations/sandbox/sandbox.module';
import { UsersModule } from '../users';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';

@Module({
  imports: [CryptoModule, AiModule, SandboxModule, EmailModule, UsersModule],
  providers: [IntegrationsService],
  controllers: [IntegrationsController],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
