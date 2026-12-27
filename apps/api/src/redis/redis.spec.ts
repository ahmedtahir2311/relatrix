import { Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { parseRedisConnection } from './redis-connection';
import { RedisService } from './redis.service';

jest.mock('ioredis');

describe('parseRedisConnection', () => {
  it('reads host, port, password and database from the URL', () => {
    expect(parseRedisConnection('redis://:s3cret@cache.example:6380/2')).toMatchObject({
      host: 'cache.example',
      port: 6380,
      password: 's3cret',
      db: 2,
    });
  });

  it('defaults the port and database', () => {
    expect(parseRedisConnection('redis://cache.example')).toMatchObject({ port: 6379, db: 0, password: undefined });
  });

  it('falls back to local Redis for something that is not a URL', () => {
    expect(parseRedisConnection('nonsense')).toMatchObject({ host: '127.0.0.1', port: 6379 });
  });

  it.each(['redis://cache.example', 'nonsense'])('never limits retries, which BullMQ requires (%s)', (url) => {
    expect(parseRedisConnection(url).maxRetriesPerRequest).toBeNull();
  });
});

describe('RedisService', () => {
  const client = {
    on: jest.fn(),
    connect: jest.fn(),
    quit: jest.fn(),
    ping: jest.fn(),
    setex: jest.fn(),
    get: jest.fn(),
    eval: jest.fn(),
    del: jest.fn(),
  };
  let service: RedisService;
  let warn: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    (Redis as unknown as jest.Mock).mockImplementation(() => client);
    client.connect.mockResolvedValue(undefined);
    service = new RedisService();
    service.onModuleInit();
  });

  it('starts even if Redis is down', async () => {
    client.connect.mockRejectedValue(new Error('ECONNREFUSED'));
    expect(() => new RedisService().onModuleInit()).not.toThrow();
    await new Promise(setImmediate);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('ECONNREFUSED'));
  });

  it('backs off between retries, up to five seconds', () => {
    const { retryStrategy } = (Redis as unknown as jest.Mock).mock.calls[0][1];
    expect([1, 4, 10, 1000].map(retryStrategy)).toEqual([500, 2000, 5000, 5000]);
  });

  it('survives connection events', () => {
    for (const [, handler] of client.on.mock.calls) expect(() => handler(new Error('gone'))).not.toThrow();
    expect(client.on.mock.calls.map(([event]) => event)).toEqual(['connect', 'ready', 'error', 'reconnecting']);
  });

  it('blacklists an access token until it would have expired', async () => {
    await service.blacklistToken('j1', 900);
    expect(client.setex).toHaveBeenCalledWith('bl:j1', 900, '1');
  });

  it.each([['1', true], [null, false]])('stored value %p → blacklisted %p', async (value, expected) => {
    client.get.mockResolvedValue(value);
    await expect(service.isTokenBlacklisted('j1')).resolves.toBe(expected);
    expect(client.get).toHaveBeenCalledWith('bl:j1');
  });

  it('stores, exchanges and revokes refresh tokens under their own prefix', async () => {
    client.eval.mockResolvedValueOnce('u1').mockResolvedValueOnce(null);
    await service.storeRefreshToken('r1', 'u1', 60);
    expect(client.setex).toHaveBeenCalledWith('rt:r1', 60, 'u1');
    await expect(service.exchangeRefreshToken('r1', 'r2', 60)).resolves.toBe('u1');
    expect(client.eval).toHaveBeenCalledWith(expect.any(String), 3, 'rt:r1', 'rt-used:r1', 'rt:r2', 60, 60, 'r2');
    await expect(service.exchangeRefreshToken('r1', 'r3', 60)).resolves.toBeNull();
    await service.revokeRefreshToken('r1');
    expect(client.del).toHaveBeenCalledWith('rt:r1');
  });

  it('ping measures latency and passes failures on', async () => {
    client.ping.mockResolvedValueOnce('PONG');
    await expect(service.ping()).resolves.toBeGreaterThanOrEqual(0);
    client.ping.mockRejectedValueOnce(new Error('down'));
    await expect(service.ping()).rejects.toThrow('down');
  });

  it('closes the connection on shutdown', async () => {
    await service.onModuleDestroy();
    expect(client.quit).toHaveBeenCalled();
  });
});
