import { Logger } from '@nestjs/common';
import type { RedisService } from '../../redis/redis.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';

describe('RedisThrottlerStorage', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => (warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation()));
  afterEach(() => jest.restoreAllMocks());

  const setup = (client: { status?: string; eval: jest.Mock }) =>
    new RedisThrottlerStorage({ client: { status: 'ready', ...client } } as unknown as RedisService);
  const hit = (storage: RedisThrottlerStorage) => storage.increment('k', 60_000, 2, 60_000, 'auth');

  it('blocks over the limit until the minute is over', async () => {
    const evaluate = jest.fn().mockResolvedValueOnce([2, 30_500]).mockResolvedValueOnce([3, 20_100]);
    const storage = setup({ eval: evaluate });
    await expect(hit(storage)).resolves.toEqual({ totalHits: 2, timeToExpire: 31, isBlocked: false, timeToBlockExpire: 0 });
    await expect(hit(storage)).resolves.toEqual({ totalHits: 3, timeToExpire: 21, isBlocked: true, timeToBlockExpire: 21 });
    expect(evaluate).toHaveBeenCalledWith(expect.any(String), 1, 'tl:k', 60_000);
  });

  it.each([
    ['is not connected', { status: 'reconnecting', eval: jest.fn() }],
    ['fails', { eval: jest.fn().mockRejectedValue(new Error('READONLY')) }],
    ['does not answer', { eval: jest.fn(() => new Promise(() => undefined)) }],
  ])('still limits when Redis %s, and says so once', async (_case, client) => {
    const storage = setup(client);
    const hits = [await hit(storage), await hit(storage), await hit(storage)];
    expect(hits.map((h) => h.isBlocked)).toEqual([false, false, true]);
    expect(warn).toHaveBeenCalledTimes(1);
    storage.onApplicationShutdown();
  });
});
