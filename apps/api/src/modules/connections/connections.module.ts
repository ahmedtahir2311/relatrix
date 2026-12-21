import { Module } from '@nestjs/common';
import { CryptoModule } from '../../common/security/crypto.module';
import { TargetDbModule } from '../../integrations/target-db/target-db.module';
import { ConnectionsService } from './connections.service';
import { ConnectionsController } from './connections.controller';

@Module({
  imports: [CryptoModule, TargetDbModule],
  providers: [ConnectionsService],
  controllers: [ConnectionsController],
})
export class ConnectionsModule {}
