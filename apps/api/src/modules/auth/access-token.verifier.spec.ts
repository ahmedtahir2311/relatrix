import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { RedisService } from '../../redis/redis.service';
import type { UsersService } from '../users';
import type { JwtPayload } from '../../common/auth/auth.types';
import { AccessTokenVerifier } from './access-token.verifier';

const user = { id: 'u1', email: 'a@example.com', name: 'A', tokenVersion: 2 };

function makeVerifier(opts: { blacklisted?: boolean; userExists?: boolean } = {}) {
  const redis = { isTokenBlacklisted: jest.fn().mockResolvedValue(opts.blacklisted ?? false) };
  const users = { findById: jest.fn().mockResolvedValue(opts.userExists === false ? null : user) };
  const jwt = { verify: jest.fn() };
  const verifier = new AccessTokenVerifier(
    jwt as unknown as JwtService,
    redis as unknown as RedisService,
    users as unknown as UsersService,
  );
  return { verifier, jwt };
}

const access: JwtPayload = { sub: 'u1', jti: 'j1', email: 'a@example.com', type: 'access', ver: 2, rtjti: 'r1' };

describe('AccessTokenVerifier', () => {
  it('accepts a current access token', async () => {
    const { verifier } = makeVerifier();
    await expect(verifier.validatePayload(access)).resolves.toEqual({
      id: 'u1', email: 'a@example.com', name: 'A', mustConfirmEmail: false, jti: 'j1', rtjti: 'r1',
    });
  });

  it('rejects a refresh token used as an access token', async () => {
    const { verifier } = makeVerifier();
    const refresh = { ...access, type: 'refresh' } as unknown as JwtPayload;
    await expect(verifier.validatePayload(refresh)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a token with no type (issued before types existed)', async () => {
    const { verifier } = makeVerifier();
    const legacy = { ...access, type: undefined } as unknown as JwtPayload;
    await expect(verifier.validatePayload(legacy)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a token issued before the last password change', async () => {
    const { verifier } = makeVerifier();
    await expect(verifier.validatePayload({ ...access, ver: 1 })).rejects.toThrow(/Session has ended/);
  });

  it('rejects a signed-out token', async () => {
    const { verifier } = makeVerifier({ blacklisted: true });
    await expect(verifier.validatePayload(access)).rejects.toThrow(/revoked/);
  });

  it('rejects a token for a deleted user', async () => {
    const { verifier } = makeVerifier({ userExists: false });
    await expect(verifier.validatePayload(access)).rejects.toThrow(UnauthorizedException);
  });

  it('turns a bad signature into 401', async () => {
    const { verifier, jwt } = makeVerifier();
    jwt.verify.mockImplementation(() => {
      throw new Error('invalid signature');
    });
    await expect(verifier.verify('x.y.z')).rejects.toThrow(UnauthorizedException);
  });
});
