import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ConfirmedEmail } from './confirmed-email.decorator';
import { CurrentUser } from './current-user.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import { Public } from './public.decorator';

class Routes {
  @Public()
  open() {}
  closed() {}
  @ConfirmedEmail()
  reachesOut() {}
}

@Public()
class OpenRoutes {
  inherited() {}
}

function contextFor(cls: new () => object, handler: () => void, request: object = {}) {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const guard = new JwtAuthGuard(new Reflector());
  const passport = jest.spyOn(AuthGuard('jwt').prototype, 'canActivate');

  beforeEach(() => passport.mockReset().mockReturnValue('checked by passport' as never));
  afterAll(() => passport.mockRestore());

  it('lets a @Public() handler through without checking the token', () => {
    expect(guard.canActivate(contextFor(Routes, Routes.prototype.open))).toBe(true);
    expect(passport).not.toHaveBeenCalled();
  });

  it('honours @Public() on the controller class', () => {
    expect(guard.canActivate(contextFor(OpenRoutes, OpenRoutes.prototype.inherited))).toBe(true);
  });

  it('hands every other route to passport', () => {
    expect(guard.canActivate(contextFor(Routes, Routes.prototype.closed))).toBe('checked by passport');
  });

  it('returns the verified user', () => {
    const user = { id: 'u1' };
    expect(guard.handleRequest(null as unknown as Error, user)).toBe(user);
  });

  it('answers 401 when there is no user', () => {
    expect(() => guard.handleRequest(null as unknown as Error, undefined)).toThrow(UnauthorizedException);
    expect(() => guard.handleRequest(undefined as unknown as Error, false)).toThrow('Authentication required');
  });

  it('keeps a user who has to confirm their email from routes that reach outside', () => {
    const unconfirmed = { id: 'u1', mustConfirmEmail: true };
    const ask = (user: object, handler: () => void) => () => guard.handleRequest(null as unknown as Error, user, undefined, contextFor(Routes, handler));
    expect(ask(unconfirmed, Routes.prototype.reachesOut)).toThrow('Confirm your email address first');
    expect(ask(unconfirmed, Routes.prototype.closed)()).toBe(unconfirmed);
    expect(ask({ id: 'u1', mustConfirmEmail: false }, Routes.prototype.reachesOut)).not.toThrow();
  });

  it('keeps the original error, even if a user is present', () => {
    const err = new UnauthorizedException('Token has been revoked');
    expect(() => guard.handleRequest(err, { id: 'u1' })).toThrow(err);
  });
});

describe('@CurrentUser()', () => {
  it('reads the user the guard attached to the request', () => {
    class Target {
      handler(@CurrentUser() _user: unknown) {}
    }
    const meta = Reflect.getMetadata(ROUTE_ARGS_METADATA, Target, 'handler');
    const { factory } = Object.values(meta)[0] as { factory: (data: unknown, ctx: ExecutionContext) => unknown };
    const user = { id: 'u1' };
    expect(factory(undefined, contextFor(Target, Target.prototype.handler as () => void, { user }))).toBe(user);
  });
});
