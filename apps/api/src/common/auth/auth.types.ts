/** Claims inside an access token signed by AuthService. */
export interface JwtPayload {
  sub: string;
  jti: string;
  email: string;
  /** Tells access tokens from refresh tokens: only 'access' opens the API. */
  type: 'access';
  /** The user's tokenVersion when the token was issued. */
  ver: number;
  rtjti?: string; // paired refresh token JTI — used to revoke it on sign-out
  iat?: number;
  exp?: number;
}

/** Claims inside a refresh token. It is accepted only by POST /auth/refresh. */
export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  email: string;
  type: 'refresh';
  ver: number;
  iat?: number;
  exp?: number;
}

/** Claims inside the link of a confirmation email. It opens nothing: it only proves that `email` was read. */
export interface ConfirmEmailPayload {
  sub: string;
  email: string;
  type: 'confirm-email';
}

/** The one algorithm tokens are signed and verified with. */
export const JWT_ALGORITHM = 'HS256';

/** The user JwtStrategy attaches to the request once a token is verified. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  mustConfirmEmail: boolean;
  jti: string;
  rtjti?: string;
}
