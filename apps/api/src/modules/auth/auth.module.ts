import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { env } from '../../config/env';
import { IntegrationsModule } from '../integrations';
import { UsersModule } from '../users';
import { EmailModule } from '../../integrations/email/email.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { AccessTokenVerifier } from './access-token.verifier';
import { JWT_ALGORITHM } from '../../common/auth/auth.types';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({
      secret: env.JWT_SECRET,
      // Cast needed: @nestjs/jwt v11 uses ms.StringValue; string is compatible at runtime
      signOptions: { algorithm: JWT_ALGORITHM, expiresIn: env.JWT_EXPIRES_IN as unknown as number },
      verifyOptions: { algorithms: [JWT_ALGORITHM] },
    }),
    UsersModule,
    EmailModule,
    IntegrationsModule,
  ],
  providers: [AuthService, JwtStrategy, AccessTokenVerifier],
  controllers: [AuthController],
  exports: [AuthService, JwtStrategy, PassportModule, JwtModule, AccessTokenVerifier],
})
export class AuthModule {}
