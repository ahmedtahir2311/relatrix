import { ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import type { ApiErrorCode } from '@relatrix/contracts';
import type { AuthenticatedUser } from './auth.types';
import { NEEDS_CONFIRMED_EMAIL_KEY } from './confirmed-email.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) return true;

    return super.canActivate(context);
  }

  handleRequest<T>(err: Error, user: T, _info?: unknown, context?: ExecutionContext): T {
    if (err || !user) {
      throw err ?? new UnauthorizedException('Authentication required');
    }
    const needsConfirmed = context && this.reflector.getAllAndOverride<boolean>(NEEDS_CONFIRMED_EMAIL_KEY, [context.getHandler(), context.getClass()]);
    if (needsConfirmed && (user as unknown as AuthenticatedUser).mustConfirmEmail) {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_CONFIRMED' satisfies ApiErrorCode,
        message: 'Confirm your email address first. The link is in the email we sent you.',
      });
    }
    return user;
  }
}
