import type { ThrottlerOptions } from '@nestjs/throttler';

/**
 * Named rate limits. Every request counts against all three; each defaults to
 * 120 req/min per IP, and routes tighten the one that matters to them with
 * @Throttle, e.g. @Throttle({ auth: { ttl: 60_000, limit: 5 } }).
 *
 * - global:    baseline for every route
 * - auth:      tightened on sign-in, sign-up and password reset
 * - sensitive: tightened on GET /connections/:id/credentials, which returns a
 *              decrypted plaintext password
 */
export const throttlers: ThrottlerOptions[] = [
  { name: 'global', ttl: 60_000, limit: 120 },
  { name: 'auth', ttl: 60_000, limit: 120 },
  { name: 'sensitive', ttl: 60_000, limit: 120 },
];
