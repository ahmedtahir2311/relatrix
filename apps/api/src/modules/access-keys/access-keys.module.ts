import { Module } from '@nestjs/common';
import { AccessKeyGuard } from './access-key.guard';
import { AccessKeysController } from './access-keys.controller';
import { AccessKeysService } from './access-keys.service';

@Module({
  providers: [AccessKeysService, AccessKeyGuard],
  controllers: [AccessKeysController],
  exports: [AccessKeysService, AccessKeyGuard],
})
export class AccessKeysModule {}
