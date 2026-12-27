import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { env } from '../config/env';

/** How long a used refresh token can still be exchanged, in case the answer to the first exchange got lost. */
const RETRY_SECONDS = 60;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);

  client!: Redis;

  onModuleInit() {
    this.client = new Redis(env.REDIS_URL, {
      // lazyConnect lets the app start even if Redis isn't up yet
      lazyConnect: true,
      enableReadyCheck: false,
      maxRetriesPerRequest: null,
      retryStrategy: (times) => Math.min(times * 500, 5_000),
    });

    this.client.on('connect', () => this.logger.log('Redis connected'));
    this.client.on('ready', () => this.logger.log('Redis ready'));
    this.client.on('error', (err) => this.logger.warn(`Redis unavailable: ${err.message}`));
    this.client.on('reconnecting', () => this.logger.warn('Redis reconnecting…'));

    // Attempt connection in background — never crash the app if Redis is down
    this.client.connect().catch((err) => {
      this.logger.warn(`Redis initial connect failed (will retry): ${err.message}`);
    });
  }

  async onModuleDestroy() {
    await this.client.quit();
    this.logger.log('Redis connection closed');
  }

  async ping(): Promise<number> {
    const start = Date.now();
    await this.client.ping();
    return Date.now() - start;
  }

  // ── Token blacklist helpers ──────────────────────────────────────────────────

  async blacklistToken(jti: string, ttlSeconds: number): Promise<void> {
    await this.client.setex(`bl:${jti}`, ttlSeconds, '1');
  }

  async isTokenBlacklisted(jti: string): Promise<boolean> {
    const val = await this.client.get(`bl:${jti}`);
    return val === '1';
  }

  // ── Refresh token store ──────────────────────────────────────────────────────

  async storeRefreshToken(jti: string, userId: string, ttlSeconds: number): Promise<void> {
    await this.client.setex(`rt:${jti}`, ttlSeconds, userId);
  }

  /**
   * Exchanges a refresh token for the one that follows it, and returns whose
   * it is. Null if it is unknown, revoked or used.
   *
   * A used one can be exchanged again for a minute, but only while the first
   * to follow it is unused: then its owner may never have received it. Once
   * that one is exchanged or signed out, this one is worthless.
   */
  async exchangeRefreshToken(jti: string, nextJti: string, ttlSeconds: number): Promise<string | null> {
    // A script runs as one command, so parallel requests can't get in between
    return (await this.client.eval(
      `local owner = redis.call('GETDEL', KEYS[1])
       if owner then
         redis.call('SETEX', KEYS[2], ARGV[2], ARGV[3])
       else
         local follower = redis.call('GET', KEYS[2])
         owner = follower and redis.call('GET', 'rt:' .. follower)
         if not owner then return nil end
       end
       redis.call('SETEX', KEYS[3], ARGV[1], owner)
       return owner`,
      3, `rt:${jti}`, `rt-used:${jti}`, `rt:${nextJti}`,
      ttlSeconds, RETRY_SECONDS, nextJti,
    )) as string | null;
  }

  async revokeRefreshToken(jti: string): Promise<void> {
    await this.client.del(`rt:${jti}`);
  }
}
