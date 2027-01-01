// Public API of the auth module. Other modules import only from here.
// Shared auth pieces (guard, decorators, token types) live in common/auth.
export { AuthModule } from './auth.module';
export { AuthService } from './auth.service';
export { AccessTokenVerifier } from './access-token.verifier';
