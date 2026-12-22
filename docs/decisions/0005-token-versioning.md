# 0005. End sessions with a per-user token version

- Status: Accepted
- Date: 2026-12-22

## Context

Access tokens are stateless JWTs. Signing out puts one token on a Redis list,
but changing or resetting the password left every other session working: a
stolen token or a forgotten device stayed signed in. The security pass also
found refresh tokens accepted as access tokens.

## Decision

`users.token_version` (integer, default 0) is copied into every token as
`ver`. Changing or resetting the password increments it in the same `UPDATE`
that stores the new hash. `AccessTokenVerifier` (HTTP and WebSocket) and the
refresh endpoint reject tokens whose `ver` doesn't match. Change-password
returns a fresh session so the caller stays signed in. Tokens also carry
`type` (`access` or `refresh`), and only access tokens open the API.

Alternatives considered:

- **A "revoked before" timestamp in Redis.** No migration, but JWT `iat` has
  one-second precision, so a token issued in the same second as the change
  could survive. And it is lost if Redis is flushed.
- **Server-side sessions.** Precise, but a lookup and a write for every
  session, and a bigger change than the problem needed.

## Consequences

- Revocation is exact and survives a Redis restart.
- No extra cost per request: the verifier already loads the user.
- Needs migration `0001_token_version`.
- After deploying, tokens without `type` are refused once; the web app
  refreshes and carries on. Refresh tokens without `ver` count as version 0.
- Revoking one session, rather than all of them, still uses the Redis list.
