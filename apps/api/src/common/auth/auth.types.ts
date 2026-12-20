/** Claims inside an access token signed by AuthService. */
export interface JwtPayload {
  sub: string;
  jti: string;
  email: string;
  rtjti?: string; // paired refresh token JTI — used to revoke it on sign-out
  iat?: number;
  exp?: number;
}

/** The user JwtStrategy attaches to the request once a token is verified. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  jti: string;
  rtjti?: string;
}
