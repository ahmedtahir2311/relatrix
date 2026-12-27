import { Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ThrottlerStorageService, type ThrottlerStorage } from '@nestjs/throttler';
import type { RedisService } from '../../redis/redis.service';

type Hits = Awaited<ReturnType<ThrottlerStorage['increment']>>;

/** Longer than Redis ever needs, and short enough not to notice. */
const TIMEOUT_MS = 500;

// One command, so that a counter can't be left without an end
const COUNT = `
  local hits = redis.call('INCR', KEYS[1])
  if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
  return {hits, redis.call('PTTL', KEYS[1])}`;

/**
 * Counts requests in Redis, so that all API processes share one limit. While
 * Redis is away each process counts on its own, rather than letting everyone
 * wait or lifting the limits.
 */
export class RedisThrottlerStorage implements ThrottlerStorage, OnApplicationShutdown {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly own = new ThrottlerStorageService();
  private isAway = false;

  constructor(private readonly redis: RedisService) {}

  async increment(key: string, ttl: number, limit: number, blockDuration: number, name: string): Promise<Hits> {
    try {
      const [totalHits, left] = await this.count(key, ttl);
      this.isAway = false;
      const seconds = Math.ceil(left / 1000);
      const isBlocked = totalHits > limit;
      return { totalHits, timeToExpire: seconds, isBlocked, timeToBlockExpire: isBlocked ? seconds : 0 };
    } catch (err) {
      if (!this.isAway) this.logger.warn(`Rate limits are counted in this process only: ${(err as Error).message}`);
      this.isAway = true;
      return this.own.increment(key, ttl, limit, blockDuration, name);
    }
  }

  onApplicationShutdown(): void {
    this.own.onApplicationShutdown();
  }

  private async count(key: string, ttl: number): Promise<[number, number]> {
    const { client } = this.redis;
    // The client keeps commands until Redis is back, which could be never
    if (client.status !== 'ready') throw new Error('Redis is not connected');
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Redis does not answer')), TIMEOUT_MS);
    });
    try {
      return await Promise.race([client.eval(COUNT, 1, `tl:${key}`, ttl) as Promise<[number, number]>, late]);
    } finally {
      clearTimeout(timer);
    }
  }
}
