import { Module } from '@nestjs/common';
import { CryptoService } from '../../common/security/crypto.service';
import { DbDriverFactory } from '../../integrations/target-db/db-driver.factory';
import { ConnectionsService } from './connections.service';
import { ConnectionsController } from './connections.controller';

@Module({
  providers: [CryptoService, DbDriverFactory, ConnectionsService],
  controllers: [ConnectionsController],
  exports: [CryptoService, DbDriverFactory, ConnectionsService],
})
export class ConnectionsModule {}
