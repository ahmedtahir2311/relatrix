import { Module } from '@nestjs/common';
import { CryptoService } from './crypto.service';

/** AES-256-GCM encryption for secrets stored at rest (saved DB passwords). */
@Module({
  providers: [CryptoService],
  exports: [CryptoService],
})
export class CryptoModule {}
