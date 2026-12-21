import { Module } from '@nestjs/common';
import { CryptoModule } from '../../common/security/crypto.module';
import { DbDriverFactory } from './db-driver.factory';

/**
 * Connections to users' own databases (the targets they generate data into
 * and migrate schemas onto). DbDriverFactory is the only way in: it decrypts
 * stored credentials and runs the SSRF check before any driver is created.
 */
@Module({
  imports: [CryptoModule],
  providers: [DbDriverFactory],
  exports: [DbDriverFactory],
})
export class TargetDbModule {}
