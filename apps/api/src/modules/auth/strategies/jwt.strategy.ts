import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { env } from '../../../config/env';
import { JWT_ALGORITHM, type AuthenticatedUser, type JwtPayload } from '../../../common/auth/auth.types';
import { AccessTokenVerifier } from '../access-token.verifier';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly verifier: AccessTokenVerifier) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env.JWT_SECRET,
      algorithms: [JWT_ALGORITHM],
    });
  }

  validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    return this.verifier.validatePayload(payload);
  }
}
