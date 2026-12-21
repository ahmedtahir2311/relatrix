/** ioredis connection options for BullMQ, built from a redis:// URL. */
export function parseRedisConnection(url: string) {
  try {
    const u = new URL(url);
    return {
      host: u.hostname,
      port: parseInt(u.port || '6379', 10),
      password: u.password || undefined,
      db: parseInt(u.pathname.replace(/^\//, '') || '0', 10),
      lazyConnect: true,
      enableReadyCheck: false,
      maxRetriesPerRequest: null as unknown as number, // required by BullMQ
    };
  } catch {
    return {
      host: '127.0.0.1',
      port: 6379,
      lazyConnect: true,
      maxRetriesPerRequest: null as unknown as number,
    };
  }
}
