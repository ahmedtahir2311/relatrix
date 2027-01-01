import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { eq, and, gt, isNull } from 'drizzle-orm';
import { DrizzleService } from '../../database/drizzle.service';
import { isUniqueViolation } from '../../database/errors';
import { passwordResetTokens } from '../../database/schema';
import { RedisService } from '../../redis/redis.service';
import { IntegrationsService } from '../integrations';
import { UsersService, toUser } from '../users';
import { EmailService } from '../../integrations/email/email.service';
import { env } from '../../config/env';
import type { ConfirmEmailPayload, JwtPayload, RefreshTokenPayload } from '../../common/auth/auth.types';
import type { User as UserRow } from '../../database/schema';
import {
  type ChangePasswordDto,
  type ConfirmEmailDto,
  type ForgotPasswordDto,
  type RefreshTokenDto,
  type ResetPasswordDto,
  type SignInDto,
  type SignUpDto,
  type UpdateProfileDto,
  type AuthSession,
  type User,
} from '@relatrix/contracts';

const BCRYPT_ROUNDS = 12;
const RESET_TOKEN_EXPIRES_MINUTES = 60;
const CONFIRM_TOKEN_EXPIRES = '24h';
const BAD_CONFIRM_LINK = 'This link has expired, or a newer one took its place. Ask for a new one on your account page.';

/**
 * Two requests can both find an email free; the unique index stops the second
 * one. Answers 409 for it, like the check does.
 */
function rethrowTaken(message: string) {
  return (err: unknown): never => {
    throw isUniqueViolation(err) ? new ConflictException(message) : err;
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly db: DrizzleService,
    private readonly redis: RedisService,
    private readonly email: EmailService,
    private readonly integrations: IntegrationsService,
    private readonly jwt: JwtService,
  ) {}

  // ── Sign-up ────────────────────────────────────────────────────────────────

  async signUp(dto: SignUpDto): Promise<AuthSession> {
    const existing = await this.users.findByEmail(dto.email);
    if (existing) throw new ConflictException('An account with this email already exists');

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.users
      .create({ email: dto.email, name: dto.name, passwordHash })
      .catch(rethrowTaken('An account with this email already exists'));

    this.sendConfirmation(user, user.email);

    return this.startSession(user);
  }

  // ── Confirming an email address ────────────────────────────────────────────

  /**
   * The link only shows that whoever has it can read that address, so it
   * doesn't sign anyone in, and opening it twice does no harm.
   */
  async confirmEmail(dto: ConfirmEmailDto): Promise<void> {
    let payload: ConfirmEmailPayload;
    try {
      payload = this.jwt.verify<ConfirmEmailPayload>(dto.token);
    } catch {
      throw new BadRequestException(BAD_CONFIRM_LINK);
    }
    // Session tokens are signed with the same key
    if (payload.type !== 'confirm-email') throw new BadRequestException(BAD_CONFIRM_LINK);

    const isConfirmed = await this.users
      .confirmEmail(payload.sub, payload.email)
      .catch(rethrowTaken('Another account uses this email by now'));
    if (!isConfirmed) throw new BadRequestException(BAD_CONFIRM_LINK);
  }

  async resendConfirmation(userId: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    const email = user.pendingEmail ?? (user.emailVerifiedAt ? null : user.email);
    if (email) this.sendConfirmation(user, email);
  }

  /** Not awaited: the answer shouldn't wait for the mail server. */
  private sendConfirmation(user: UserRow, email: string): void {
    if (!this.email.canSend) return;
    const payload: ConfirmEmailPayload = { sub: user.id, email, type: 'confirm-email' };
    const token = this.jwt.sign(payload, { expiresIn: CONFIRM_TOKEN_EXPIRES });
    void this.email.sendConfirmation(email, token, user.name, email === user.email);
  }

  // ── Sign-in ────────────────────────────────────────────────────────────────

  async signIn(dto: SignInDto): Promise<AuthSession> {
    const user = await this.users.findByEmail(dto.email);

    // Always run bcrypt to prevent timing attacks even when user not found
    const hash = user?.passwordHash ?? '$2b$12$invalidhashtopreventtimingattacks000000000000000000000';
    const passwordMatch = await bcrypt.compare(dto.password, hash);

    if (!user || !passwordMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.startSession(user);
  }

  // ── Sign-out ───────────────────────────────────────────────────────────────

  async signOut(jti: string, rtjti?: string): Promise<void> {
    const ttl = this.parseDurationToSeconds(env.JWT_EXPIRES_IN);
    const ops: Promise<unknown>[] = [this.redis.blacklistToken(jti, ttl)];
    if (rtjti) ops.push(this.redis.revokeRefreshToken(rtjti));
    await Promise.all(ops);
  }

  // ── Refresh ────────────────────────────────────────────────────────────────

  async refresh(dto: RefreshTokenDto): Promise<AuthSession> {
    let payload: RefreshTokenPayload;
    try {
      payload = this.jwt.verify<RefreshTokenPayload>(dto.refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid token type');
    }

    const user = await this.users.findById(payload.sub);
    if (!user) throw new UnauthorizedException('User no longer exists');

    // Issued before the last password change or reset (tokens from before
    // versioning carry no ver and count as version 0)
    if ((payload.ver ?? 0) !== user.tokenVersion) {
      throw new UnauthorizedException('Session has ended, sign in again');
    }

    const next = crypto.randomUUID();
    if (!(await this.redis.exchangeRefreshToken(payload.jti, next, this.refreshTtl()))) {
      throw new UnauthorizedException('Refresh token has been revoked or already used');
    }
    return { user: toUser(user), ...this.signTokenPair(user, next) };
  }

  // ── Profile ────────────────────────────────────────────────────────────────

  async getMe(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return toUser(user);
  }

  async updateMe(userId: string, dto: UpdateProfileDto): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const email = dto.email?.toLowerCase();
    const isNewEmail = email !== undefined && email !== user.email;
    // 400, not 401: that would tell the web app that the session ended
    if (isNewEmail && !(await bcrypt.compare(dto.currentPassword ?? '', user.passwordHash))) {
      throw new BadRequestException(dto.currentPassword ? 'This is not your password' : 'Enter your password to change your email');
    }
    if (isNewEmail && (await this.users.findByEmail(email))) {
      throw new ConflictException('This email is already taken');
    }

    const updated = await this.users
      .update(userId, {
        ...(dto.name && { name: dto.name }),
        ...(email && this.emailChange(email, isNewEmail)),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl }),
      })
      .catch(rethrowTaken('This email is already taken'));

    if (isNewEmail) this.sendConfirmation(updated, email);
    return toUser(updated);
  }

  /** Asking for the address they have already takes back a change that waits. */
  private emailChange(email: string, isNew: boolean): Partial<UserRow> {
    if (!isNew) return { pendingEmail: null };
    return this.email.canSend ? { pendingEmail: email } : { email, emailVerifiedAt: null, pendingEmail: null };
  }

  /** For what a stolen session must not be able to do. */
  async checkPassword(userId: string, password: string): Promise<boolean> {
    const user = await this.users.findById(userId);
    return user !== null && bcrypt.compare(password, user.passwordHash);
  }

  // ── Forgot password ────────────────────────────────────────────────────────

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await this.users.findByEmail(dto.email);

    // Always return success — never reveal whether the email exists
    if (!user) {
      this.logger.debug(`Password reset requested for unknown email: ${dto.email}`);
      return;
    }

    // Invalidate any existing tokens for this user
    await this.db.db
      .delete(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, user.id));

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRES_MINUTES * 60 * 1000);

    await this.db.db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    // Not awaited: the wait would tell which emails exist
    void this.sendReset(user, rawToken);
  }

  /** Through the mail server the user connected, if it can still be used. */
  private async sendReset(user: UserRow, token: string): Promise<void> {
    const own = await this.integrations.mailServer(user.id).catch((err: Error) => {
      this.logger.warn(`A user's mail server can't be used: ${err.message}`);
      return undefined;
    });
    await this.email.sendPasswordReset(user.email, token, own);
  }

  // ── Reset password ─────────────────────────────────────────────────────────

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenHash = crypto.createHash('sha256').update(dto.token).digest('hex');

    const [record] = await this.db.db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          gt(passwordResetTokens.expiresAt, new Date()),
          isNull(passwordResetTokens.usedAt),
        ),
      )
      .limit(1);

    if (!record) {
      throw new BadRequestException('Reset token is invalid or has expired');
    }

    // Claim the token first; the usedAt condition lets only one of two
    // parallel requests with the same token through
    const [claimed] = await this.db.db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResetTokens.id, record.id), isNull(passwordResetTokens.usedAt)))
      .returning({ id: passwordResetTokens.id });
    if (!claimed) {
      throw new BadRequestException('Reset token is invalid or has expired');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    // Ends every session: whoever knew the old password is signed out too
    await this.users.setPassword(record.userId, passwordHash);
  }

  // ── Change password ────────────────────────────────────────────────────────

  /**
   * Ends every session the user has, including this one, and returns a new
   * session for the caller so they stay signed in.
   */
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<AuthSession> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const match = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!match) throw new UnauthorizedException('Current password is incorrect');

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current password');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    const updated = await this.users.setPassword(userId, passwordHash);
    return this.startSession(updated);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private async startSession(user: UserRow): Promise<AuthSession> {
    const rtjti = crypto.randomUUID();
    await this.redis.storeRefreshToken(rtjti, user.id, this.refreshTtl());
    return { user: toUser(user), ...this.signTokenPair(user, rtjti) };
  }

  /** rtjti: the ID of a refresh token that Redis knows already. */
  private signTokenPair(user: UserRow, rtjti: string): Omit<AuthSession, 'user'> {
    const userId = user.id;
    const jti = crypto.randomUUID();
    const ver = user.tokenVersion;

    // Refresh token — long-lived, accepted only by POST /auth/refresh
    const refreshPayload: RefreshTokenPayload = { sub: userId, jti: rtjti, email: user.email, type: 'refresh', ver };
    const refreshToken = this.jwt.sign(refreshPayload, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN as unknown as number,
    });

    // Access token — short-lived, carries back-reference to refresh token
    const payload: JwtPayload = { sub: userId, jti, email: user.email, type: 'access', ver, rtjti };
    const token = this.jwt.sign(payload);

    const decoded = this.jwt.decode(token) as { exp: number };
    const expiresAt = new Date(decoded.exp * 1000).toISOString();

    return { token, refreshToken, expiresAt };
  }

  private refreshTtl(): number {
    return this.parseDurationToSeconds(env.JWT_REFRESH_EXPIRES_IN);
  }

  private parseDurationToSeconds(duration: string): number {
    const match = duration.match(/^(\d+)([smhd])$/);
    if (!match) return 900; // default 15 min
    const [, value, unit] = match;
    const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
    return parseInt(value, 10) * (multipliers[unit] ?? 60);
  }
}
