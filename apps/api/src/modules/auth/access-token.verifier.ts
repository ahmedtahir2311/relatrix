import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RedisService } from '../../redis/redis.service';
import { UsersService, mustConfirmEmail } from '../users';
import type { AuthenticatedUser, JwtPayload } from '../../common/auth/auth.types';

/**
 * The one place that decides whether an access token is still good. HTTP
 * (JwtStrategy) and WebSocket (GenerationGateway) auth both go through it,
 * so they can't drift apart.
 */
@Injectable()
export class AccessTokenVerifier {
  constructor(
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    private readonly users: UsersService,
  ) {}

  /** Verifies signature and expiry, then the checks in validatePayload. */
  async verify(token: string): Promise<AuthenticatedUser> {
    let payload: JwtPayload;
    try {
      payload = this.jwt.verify<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    return this.validatePayload(payload);
  }

  /** For a payload whose signature and expiry are already verified. */
  async validatePayload(payload: JwtPayload): Promise<AuthenticatedUser> {
    // A refresh token is signed with the same key: without this check it
    // would work as a 7-day access token that sign-out can't revoke.
    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    if (await this.redis.isTokenBlacklisted(payload.jti)) {
      throw new UnauthorizedException('Token has been revoked');
    }

    const user = await this.users.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    // Issued before the last password change or reset
    if (payload.ver !== user.tokenVersion) {
      throw new UnauthorizedException('Session has ended, sign in again');
    }

    return { id: user.id, email: user.email, name: user.name, mustConfirmEmail: mustConfirmEmail(user), jti: payload.jti, rtjti: payload.rtjti };
  }
}
