import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { GenerationModule } from '../generation';
import { UsersModule } from '../users';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';

/** Deleting an account. Apart from auth, because it needs the modules that need auth. */
@Module({
  imports: [AuthModule, GenerationModule, UsersModule],
  providers: [AccountService],
  controllers: [AccountController],
})
export class AccountModule {}
