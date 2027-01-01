import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { Public } from '../../common/auth/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  changePasswordSchema,
  confirmEmailSchema,
  forgotPasswordSchema,
  refreshTokenSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  updateProfileSchema,
  type ChangePasswordDto,
  type ConfirmEmailDto,
  type ForgotPasswordDto,
  type RefreshTokenDto,
  type ResetPasswordDto,
  type SignInDto,
  type SignUpDto,
  type UpdateProfileDto,
  type AuthSession,
  type ForgotPasswordResponse,
  type OkResponse,
  type User,
} from '@relatrix/contracts';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ── Public routes ──────────────────────────────────────────────────────────

  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  @Post('sign-up')
  @ApiOperation({ summary: 'Create a new account' })
  async signUp(@Body(new ZodValidationPipe(signUpSchema)) dto: SignUpDto): Promise<AuthSession> {
    return this.authService.signUp(dto);
  }

  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 5 } })
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with email and password' })
  async signIn(@Body(new ZodValidationPipe(signInSchema)) dto: SignInDto): Promise<AuthSession> {
    return this.authService.signIn(dto);
  }

  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 3 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password reset link' })
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) dto: ForgotPasswordDto,
  ): Promise<ForgotPasswordResponse> {
    await this.authService.forgotPassword(dto);
    return { message: 'If an account exists for this email, a reset link has been sent' };
  }

  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 5 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using a reset token' })
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) dto: ResetPasswordDto,
  ): Promise<OkResponse> {
    await this.authService.resetPassword(dto);
    return { ok: true };
  }

  // Public: the link may be opened on a device that isn't signed in
  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  @Post('confirm-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm an email address with the token from the email' })
  async confirmEmail(@Body(new ZodValidationPipe(confirmEmailSchema)) dto: ConfirmEmailDto): Promise<OkResponse> {
    await this.authService.confirmEmail(dto);
    return { ok: true };
  }

  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 30 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Issue a new access + refresh token pair (rotates the refresh token)' })
  async refresh(@Body(new ZodValidationPipe(refreshTokenSchema)) dto: RefreshTokenDto): Promise<AuthSession> {
    return this.authService.refresh(dto);
  }

  // ── Authenticated routes ───────────────────────────────────────────────────

  @Post('sign-out')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Revoke the current access token and its paired refresh token' })
  async signOut(@CurrentUser() user: AuthenticatedUser): Promise<OkResponse> {
    await this.authService.signOut(user.jti, user.rtjti);
    return { ok: true };
  }

  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Get the current user profile' })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<User> {
    return this.authService.getMe(user.id);
  }

  @Post('confirm-email/resend')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @Throttle({ auth: { ttl: 60_000, limit: 3 } })
  @ApiOperation({ summary: 'Send the confirmation email again' })
  async resendConfirmation(@CurrentUser() user: AuthenticatedUser): Promise<OkResponse> {
    await this.authService.resendConfirmation(user.id);
    return { ok: true };
  }

  // A new email takes the password, and gets a link sent to it, so few a minute
  @Patch('me')
  @Throttle({ auth: { ttl: 60_000, limit: 5 } })
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Update the current user profile' })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileDto,
  ): Promise<User> {
    return this.authService.updateMe(user.id, dto);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @Throttle({ auth: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Change the password; ends every other session and returns a new one' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) dto: ChangePasswordDto,
  ): Promise<AuthSession> {
    return this.authService.changePassword(user.id, dto);
  }
}
