import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { deleteAccountSchema, type DeleteAccountDto, type OkResponse } from '@relatrix/contracts';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AccountService } from './account.service';

@ApiTags('account')
@ApiBearerAuth('access-token')
@Controller('account')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  // POST: some proxies drop the body of a DELETE
  @Post('delete')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Delete the account and everything in it, for good' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(deleteAccountSchema)) dto: DeleteAccountDto): Promise<OkResponse> {
    await this.account.remove(user.id, dto);
    return { ok: true };
  }
}
