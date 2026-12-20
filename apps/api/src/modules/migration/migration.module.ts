import { Module } from '@nestjs/common';
import { TargetDbModule } from '../../integrations/target-db/target-db.module';
import { MigrationService } from './migration.service';
import { MigrationController } from './migration.controller';

@Module({
  imports: [TargetDbModule],
  providers: [MigrationService],
  controllers: [MigrationController],
})
export class MigrationModule {}
