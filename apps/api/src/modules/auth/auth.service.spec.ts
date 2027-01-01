import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import type { DrizzleService } from '../../database/drizzle.service';
import type { IntegrationsService } from '../integrations';
import type { EmailService } from '../../integrations/email/email.service';
import type { RedisService } from '../../redis/redis.service';
import type { User as UserRow } from '../../database/schema';
import type { UsersService } from '../users';
import { env } from '../../config/env';
import { AuthService } from './auth.service';

const PASSWORD = 'correct horse';
const user: UserRow = {
  id: 'u1',
  email: 'ada@example.com',
  name: 'Ada',
  passwordHash: bcrypt.hashSync(PASSWORD, 4),
  avatarUrl: null,
  emailVerifiedAt: new Date(0),
  pendingEmail: null,
  tokenVersion: 3,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

/** Stands in for Drizzle: each awaited statement takes the next result. */
function fakeDb(results: unknown[] = []) {
  const calls: Array<[string, unknown[]]> = [];
  const chain: unknown = new Proxy(() => undefined, {
    get: (_t, method: string) =>
      method === 'then'
        ? (resolve: (v: unknown) => void) => resolve(results.shift() ?? [])
        : (...args: unknown[]) => {
            calls.push([method, args]);
            return chain;
          },
  });
  return { db: chain, calls };
}

function setup(dbResults?: unknown[]) {
  const users = {
    findByEmail: jest.fn().mockResolvedValue(user),
    findById: jest.fn().mockResolvedValue(user),
    create: jest.fn().mockResolvedValue(user),
    update: jest.fn().mockResolvedValue(user),
    confirmEmail: jest.fn().mockResolvedValue(true),
    setPassword: jest.fn().mockResolvedValue({ ...user, tokenVersion: 4 }),
  };
  const redis = {
    storeRefreshToken: jest.fn(),
    exchangeRefreshToken: jest.fn().mockResolvedValue('u1'),
    revokeRefreshToken: jest.fn(),
    blacklistToken: jest.fn(),
  };
  const email = { canSend: true, sendConfirmation: jest.fn(), sendPasswordReset: jest.fn() };
  const integrations = { mailServer: jest.fn().mockResolvedValue(undefined) };
  const jwt = new JwtService({ secret: env.JWT_SECRET, signOptions: { expiresIn: '15m' } });
  const db = fakeDb(dbResults);
  const service = new AuthService(
    users as unknown as UsersService,
    db as unknown as DrizzleService,
    redis as unknown as RedisService,
    email as unknown as EmailService,
    integrations as unknown as IntegrationsService,
    jwt,
  );
  return { service, users, redis, integrations, email, jwt, db };
}

const refreshToken = (jwt: JwtService, claims: object = {}) =>
  jwt.sign({ sub: 'u1', jti: 'r1', email: user.email, type: 'refresh', ver: 3, ...claims });

describe('AuthService', () => {
  describe('sessions', () => {
    it('issues a linked access and refresh token carrying the token version', async () => {
      const { service, jwt, redis } = setup();
      const session = await service.signIn({ email: user.email, password: PASSWORD });
      const access = jwt.verify(session.token);
      const refresh = jwt.verify(session.refreshToken);

      expect(access).toMatchObject({ sub: 'u1', type: 'access', ver: 3, rtjti: refresh.jti });
      expect(refresh).toMatchObject({ sub: 'u1', type: 'refresh', ver: 3 });
      expect(access.jti).not.toBe(refresh.jti);
      expect(refresh.exp - refresh.iat).toBe(7 * 86_400);
      expect(new Date(session.expiresAt).getTime()).toBe(access.exp * 1000);
      expect(redis.storeRefreshToken).toHaveBeenCalledWith(refresh.jti, 'u1', 7 * 86_400);
    });

    it('never returns the password hash or token version', async () => {
      const { service } = setup();
      const session = await service.signIn({ email: user.email, password: PASSWORD });
      expect(Object.keys(session.user).sort()).toEqual(['avatarUrl', 'createdAt', 'email', 'id', 'mustConfirmEmail', 'name', 'pendingEmail', 'updatedAt']);
    });
  });

  describe('signUp', () => {
    it('stores a bcrypt hash and sends a link to confirm the address', async () => {
      const { service, users, email } = setup();
      users.findByEmail.mockResolvedValue(null);
      await service.signUp({ email: user.email, name: 'Ada', password: PASSWORD });
      const { passwordHash } = users.create.mock.calls[0][0];
      expect(passwordHash).not.toContain(PASSWORD);
      expect(bcrypt.compareSync(PASSWORD, passwordHash)).toBe(true);
      expect(email.sendConfirmation).toHaveBeenCalledWith(user.email, expect.any(String), 'Ada', true);
    });

    it('refuses an email that is taken', async () => {
      const { service, users } = setup();
      await expect(service.signUp({ email: user.email, name: 'Ada', password: PASSWORD })).rejects.toMatchObject({ status: 409 });
      expect(users.create).not.toHaveBeenCalled();
    });
  });

  // Two sign-ups can both pass the check; the unique index then stops one
  it('signUp answers 409 when it loses a race for the email', async () => {
    const { service, users } = setup();
    users.findByEmail.mockResolvedValue(null);
    users.create.mockRejectedValue(Object.assign(new Error('duplicate key value'), { code: '23505' }));
    await expect(service.signUp({ email: user.email, name: 'Ada', password: PASSWORD })).rejects.toMatchObject({ status: 409 });
  });

  it.each([
    ['a wrapped driver error', Object.assign(new Error('Failed query'), { cause: { code: '23505' } }), 409],
    ['anything else', new Error('connection lost'), undefined],
  ])('updateMe on %s', async (_case, error, status) => {
    const { service, users } = setup();
    users.findByEmail.mockResolvedValue(null);
    (users as unknown as { update: jest.Mock }).update = jest.fn().mockRejectedValue(error);
    const err = await service.updateMe('u1', { email: 'new@example.com', currentPassword: PASSWORD }).catch((e) => e);
    expect(err.status).toBe(status);
  });

  it('does not wait for the mail server', async () => {
    const { service, email } = setup();
    email.sendPasswordReset.mockReturnValue(new Promise(() => undefined));
    await expect(service.forgotPassword({ email: user.email })).resolves.toBeUndefined();
    expect(email.sendPasswordReset).toHaveBeenCalled();
  });

  describe('signIn', () => {
    it('gives the same answer for a wrong password and an unknown email', async () => {
      const { service, users } = setup();
      const wrong = await service.signIn({ email: user.email, password: 'nope' }).catch((e) => e);
      users.findByEmail.mockResolvedValue(null);
      const unknown = await service.signIn({ email: 'x@example.com', password: 'nope' }).catch((e) => e);
      expect(wrong.getStatus()).toBe(401);
      expect(unknown.getResponse()).toEqual(wrong.getResponse());
    });
  });

  describe('signOut', () => {
    it('blacklists the access token and revokes its refresh token', async () => {
      const { service, redis } = setup();
      await service.signOut('j1', 'r1');
      expect(redis.blacklistToken).toHaveBeenCalledWith('j1', 900);
      expect(redis.revokeRefreshToken).toHaveBeenCalledWith('r1');
    });

    it('works for a token with no paired refresh token', async () => {
      const { service, redis } = setup();
      await service.signOut('j1');
      expect(redis.revokeRefreshToken).not.toHaveBeenCalled();
    });

    it.each([['30s', 30], ['15m', 900], ['2h', 7200], ['1d', 86_400], ['soon', 900]])(
      'JWT_EXPIRES_IN=%s blacklists for %i seconds',
      async (duration, seconds) => {
        const { service, redis } = setup();
        const original = env.JWT_EXPIRES_IN;
        env.JWT_EXPIRES_IN = duration;
        try {
          await service.signOut('j1');
        } finally {
          env.JWT_EXPIRES_IN = original;
        }
        expect(redis.blacklistToken).toHaveBeenCalledWith('j1', seconds);
      },
    );
  });

  describe('refresh', () => {
    it('exchanges the token for a new session', async () => {
      const { service, jwt, redis } = setup();
      const token = refreshToken(jwt);
      const session = await service.refresh({ refreshToken: token });
      const next = jwt.verify(session.refreshToken).jti;
      expect(next).not.toBe('r1');
      expect(redis.exchangeRefreshToken).toHaveBeenCalledWith('r1', next, 7 * 86_400);
    });

    it('refuses garbage, a foreign signature and an expired token', async () => {
      const { service, jwt, redis } = setup();
      const foreign = new JwtService({ secret: 'another secret' }).sign({ type: 'refresh', jti: 'r1' });
      const expired = jwt.sign({ type: 'refresh', jti: 'r1' }, { expiresIn: -1 });
      for (const token of ['garbage', foreign, expired]) {
        await expect(service.refresh({ refreshToken: token })).rejects.toThrow('Invalid or expired refresh token');
      }
      expect(redis.exchangeRefreshToken).not.toHaveBeenCalled();
    });

    it('refuses an access token', async () => {
      const { service, jwt } = setup();
      await expect(service.refresh({ refreshToken: refreshToken(jwt, { type: 'access' }) })).rejects.toThrow('Invalid token type');
    });

    it('refuses a token that was already used', async () => {
      const { service, jwt, redis } = setup();
      redis.exchangeRefreshToken.mockResolvedValue(null);
      await expect(service.refresh({ refreshToken: refreshToken(jwt) })).rejects.toThrow(/already used/);
    });

    it('refuses a deleted user', async () => {
      const { service, jwt, users } = setup();
      users.findById.mockResolvedValue(null);
      await expect(service.refresh({ refreshToken: refreshToken(jwt) })).rejects.toThrow('User no longer exists');
    });

    it('refuses a token from before the last password change, and issues nothing', async () => {
      const { service, jwt, redis } = setup();
      await expect(service.refresh({ refreshToken: refreshToken(jwt, { ver: 2 }) })).rejects.toThrow(/Session has ended/);
      expect(redis.exchangeRefreshToken).not.toHaveBeenCalled();
    });

    it('counts a token without a version as version 0', async () => {
      const { service, jwt, users } = setup();
      const token = refreshToken(jwt, { ver: undefined });
      await expect(service.refresh({ refreshToken: token })).rejects.toThrow(/Session has ended/);
      users.findById.mockResolvedValue({ ...user, tokenVersion: 0 });
      await expect(service.refresh({ refreshToken: token })).resolves.toHaveProperty('token');
    });
  });

  describe('profile', () => {
    it('answers 404 for a user that is gone', async () => {
      const { service, users } = setup();
      users.findById.mockResolvedValue(null);
      await expect(service.getMe('u1')).rejects.toMatchObject({ status: 404 });
    });

    it('writes only the fields that were sent, and can clear the avatar', async () => {
      const { service, users } = setup();
      await service.updateMe('u1', { name: 'Ada L' });
      expect(users.update).toHaveBeenLastCalledWith('u1', { name: 'Ada L' });
      await service.updateMe('u1', { avatarUrl: null });
      expect(users.update).toHaveBeenLastCalledWith('u1', { avatarUrl: null });
    });

    it('lets users keep their own email but not take another', async () => {
      const { service, users, email } = setup();
      await expect(service.updateMe('u1', { email: user.email.toUpperCase() })).resolves.toBeDefined();
      expect(users.update).toHaveBeenLastCalledWith('u1', { pendingEmail: null });
      expect(email.sendConfirmation).not.toHaveBeenCalled();
      users.findByEmail.mockResolvedValue({ ...user, id: 'u2' });
      await expect(service.updateMe('u1', { email: 'bob@example.com', currentPassword: PASSWORD })).rejects.toMatchObject({ status: 409 });
    });

    it.each([[undefined, 'Enter your password'], ['nope', 'not your password']])('needs the password for another email: %s', async (currentPassword, message) => {
      const { service, users, email } = setup();
      await expect(service.updateMe('u1', { email: 'new@example.com', currentPassword })).rejects.toMatchObject({ status: 400, message: expect.stringContaining(message) });
      // Nor does it tell whether that address has an account
      expect(users.findByEmail).not.toHaveBeenCalled();
      expect(users.update).not.toHaveBeenCalled();
      expect(email.sendConfirmation).not.toHaveBeenCalled();
    });

    it('keeps the old email until the new one is confirmed', async () => {
      const { service, users, email } = setup();
      users.findByEmail.mockResolvedValue(null);
      await service.updateMe('u1', { email: 'New@Example.com', currentPassword: PASSWORD });
      expect(users.update).toHaveBeenLastCalledWith('u1', { pendingEmail: 'new@example.com' });
      expect(email.sendConfirmation).toHaveBeenCalledWith('new@example.com', expect.any(String), 'Ada', false);
    });

    it('changes it at once on a server that sends no email', async () => {
      const { service, users, email } = setup();
      email.canSend = false;
      users.findByEmail.mockResolvedValue(null);
      await service.updateMe('u1', { email: 'new@example.com', currentPassword: PASSWORD });
      expect(users.update).toHaveBeenLastCalledWith('u1', { email: 'new@example.com', emailVerifiedAt: null, pendingEmail: null });
      expect(email.sendConfirmation).not.toHaveBeenCalled();
    });
  });

  describe('confirming an email', () => {
    it('takes the token that was sent, for that address only', async () => {
      const { service, users, email } = setup();
      users.findById.mockResolvedValue({ ...user, emailVerifiedAt: null });
      await service.resendConfirmation('u1');
      const [address, token] = email.sendConfirmation.mock.calls[0];
      expect(address).toBe(user.email);
      await service.confirmEmail({ token });
      expect(users.confirmEmail).toHaveBeenCalledWith('u1', user.email);
    });

    it('sends again to the address that waits, and to nobody when none does', async () => {
      const { service, users, email } = setup();
      await service.resendConfirmation('u1');
      expect(email.sendConfirmation).not.toHaveBeenCalled();
      users.findById.mockResolvedValue({ ...user, pendingEmail: 'new@example.com' });
      await service.resendConfirmation('u1');
      expect(email.sendConfirmation).toHaveBeenCalledWith('new@example.com', expect.any(String), 'Ada', false);
    });

    it('refuses garbage, an expired or foreign token, and the tokens of a session', async () => {
      const { service, users, jwt } = setup();
      const claims = { sub: 'u1', email: user.email, type: 'confirm-email' };
      const session = await service.signIn({ email: user.email, password: PASSWORD });
      const tokens = ['garbage', jwt.sign(claims, { expiresIn: -1 }), new JwtService({ secret: 'another secret' }).sign(claims), session.token, session.refreshToken];
      for (const token of tokens) await expect(service.confirmEmail({ token })).rejects.toMatchObject({ status: 400 });
      expect(users.confirmEmail).not.toHaveBeenCalled();
    });

    it('says so when the address is no longer theirs, or someone took it', async () => {
      const { service, users, jwt } = setup();
      const token = jwt.sign({ sub: 'u1', email: 'new@example.com', type: 'confirm-email' });
      users.confirmEmail.mockResolvedValueOnce(false);
      await expect(service.confirmEmail({ token })).rejects.toMatchObject({ status: 400 });
      users.confirmEmail.mockRejectedValueOnce(Object.assign(new Error('duplicate key value'), { code: '23505' }));
      await expect(service.confirmEmail({ token })).rejects.toMatchObject({ status: 409 });
    });
  });

  it('checks a password', async () => {
    const { service, users } = setup();
    await expect(service.checkPassword('u1', PASSWORD)).resolves.toBe(true);
    await expect(service.checkPassword('u1', 'nope')).resolves.toBe(false);
    users.findById.mockResolvedValue(null);
    await expect(service.checkPassword('u1', PASSWORD)).resolves.toBe(false);
  });

  describe('forgotPassword', () => {
    it('sends through the mail server the user connected, and without it when it cannot be used', async () => {
      const own = { host: 'smtp.test' };
      const { service, email, integrations } = setup();
      integrations.mailServer.mockResolvedValueOnce(own);
      await service.forgotPassword({ email: user.email });
      await new Promise(setImmediate);
      expect(email.sendPasswordReset).toHaveBeenLastCalledWith(user.email, expect.any(String), own);
      integrations.mailServer.mockRejectedValueOnce(new Error('Could not resolve host'));
      await service.forgotPassword({ email: user.email });
      await new Promise(setImmediate);
      expect(email.sendPasswordReset).toHaveBeenLastCalledWith(user.email, expect.any(String), undefined);
    });

    it('stays silent about an unknown email', async () => {
      const { service, users, email, db } = setup();
      users.findByEmail.mockResolvedValue(null);
      await expect(service.forgotPassword({ email: 'x@example.com' })).resolves.toBeUndefined();
      expect(email.sendPasswordReset).not.toHaveBeenCalled();
      expect(db.calls).toHaveLength(0);
    });

    it('replaces older tokens, stores only a hash and emails the token', async () => {
      const { service, email, db } = setup();
      const before = Date.now();
      await service.forgotPassword({ email: user.email });
      await new Promise(setImmediate);
      const raw: string = email.sendPasswordReset.mock.calls[0][1];
      const [stored] = db.calls.find(([m]) => m === 'values')![1] as [{ tokenHash: string; expiresAt: Date }];

      expect(raw).toMatch(/^[0-9a-f]{64}$/);
      expect(stored.tokenHash).toBe(createHash('sha256').update(raw).digest('hex'));
      expect(JSON.stringify(stored)).not.toContain(raw);
      const minutes = (stored.expiresAt.getTime() - before) / 60_000;
      expect(minutes).toBeGreaterThanOrEqual(60);
      expect(minutes).toBeLessThan(61);
      expect(db.calls.map(([m]) => m)).toEqual(['delete', 'where', 'insert', 'values']);
    });
  });

  describe('resetPassword', () => {
    const dto = { token: 'raw', newPassword: 'a new password' };

    it('claims the token, then sets the password', async () => {
      const { service, users } = setup([[{ id: 't1', userId: 'u1' }], [{ id: 't1' }]]);
      await service.resetPassword(dto);
      const [id, hash] = users.setPassword.mock.calls[0];
      expect(id).toBe('u1');
      expect(bcrypt.compareSync(dto.newPassword, hash)).toBe(true);
    });

    it.each([
      ['unknown, used or expired', [[]]],
      ['claimed by a parallel request', [[{ id: 't1', userId: 'u1' }], []]],
    ])('refuses a token that is %s', async (_case, results) => {
      const { service, users } = setup(results);
      await expect(service.resetPassword(dto)).rejects.toMatchObject({ status: 400 });
      expect(users.setPassword).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    it('returns a session under the new token version', async () => {
      const { service, jwt } = setup();
      const session = await service.changePassword('u1', { currentPassword: PASSWORD, newPassword: 'a new password' });
      expect(jwt.verify(session.token).ver).toBe(4);
    });

    it.each([
      ['a wrong current password', { currentPassword: 'nope', newPassword: 'a new password' }, 401],
      ['the same password again', { currentPassword: PASSWORD, newPassword: PASSWORD }, 400],
    ])('refuses %s', async (_case, dto, status) => {
      const { service, users } = setup();
      await expect(service.changePassword('u1', dto)).rejects.toMatchObject({ status });
      expect(users.setPassword).not.toHaveBeenCalled();
    });

    it('answers 404 for a user that is gone', async () => {
      const { service, users } = setup();
      users.findById.mockResolvedValue(null);
      await expect(service.changePassword('u1', { currentPassword: 'a', newPassword: 'b' })).rejects.toMatchObject({ status: 404 });
    });
  });
});
