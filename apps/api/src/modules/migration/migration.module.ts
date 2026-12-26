import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections';
import { SchemasModule } from '../schemas';
import { MigrationService } from './migration.service';
import { MigrationController } from './migration.controller';

@Module({
  imports: [ConnectionsModule, SchemasModule],
  providers: [MigrationService],
  controllers: [MigrationController],
})
export class MigrationModule {}
