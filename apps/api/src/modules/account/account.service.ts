import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { DeleteAccountDto } from '@relatrix/contracts';
import { reportError } from '../../common/error-tracking';
import { DrizzleService } from '../../database/drizzle.service';
import { AuthService } from '../auth';
import { GenerationService } from '../generation';
import { UsersService } from '../users';

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly auth: AuthService,
    private readonly generation: GenerationService,
    private readonly users: UsersService,
  ) {}

  /**
   * Deletes the account and all it owns, or nothing. Sessions and access keys
   * end with it, as each request looks for the user; so do jobs and Lab runs,
   * which look for their own row.
   */
  async remove(userId: string, { password }: DeleteAccountDto): Promise<void> {
    // 400, not 401: that would tell the web app that the session ended
    if (!(await this.auth.checkPassword(userId, password))) throw new BadRequestException('This is not your password');
    try {
      await this.db.db.transaction(async (tx) => {
        await this.users.lock(userId, tx);
        // Before the rows: without them, nothing knows which files to delete
        await this.generation.removeFilesOf(userId, tx);
        await this.users.remove(userId, tx);
      });
    } catch (err) {
      this.logger.error(`An account was not deleted: ${(err as Error).message}`);
      reportError(err);
      throw new ServiceUnavailableException('Your account could not be deleted just now, and is still there. Please try again in a few minutes.');
    }
  }
}
