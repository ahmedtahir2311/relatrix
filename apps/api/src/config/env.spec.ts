// Keep the developer's own .env out of these cases
jest.mock('dotenv', () => ({ config: jest.fn() }));

const REQUIRED = {
  DATABASE_URL: 'postgres://localhost/x',
  REDIS_URL: 'redis://localhost',
  JWT_SECRET: 's'.repeat(32),
  ENCRYPTION_KEY: 'aB'.repeat(32),
};

function load(vars: Record<string, string>): typeof import('./env') {
  process.env = vars as NodeJS.ProcessEnv;
  let mod!: typeof import('./env');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    mod = require('./env');
  });
  return mod;
}

describe('env', () => {
  const original = process.env;
  let printed: jest.SpyInstance;

  beforeEach(() => {
    printed = jest.spyOn(console, 'error').mockImplementation();
    jest.spyOn(process, 'exit').mockImplementation(((code: number) => {
      throw new Error(`exit ${code}`);
    }) as never);
  });
  afterEach(() => {
    process.env = original;
    jest.restoreAllMocks();
  });

  it('fills in defaults for everything optional', () => {
    const { env, isDev, isProd } = load(REQUIRED);
    expect(env).toEqual({
      ...REQUIRED,
      NODE_ENV: 'development',
      PORT: 3001,
      JWT_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
      CORS_ORIGINS: 'http://localhost:3000',
      LOG_LEVEL: 'debug',
    });
    expect([isDev, isProd]).toEqual([true, false]);
  });

  it('coerces the port and derives isProd', () => {
    const { env, isDev, isProd } = load({ ...REQUIRED, PORT: '8080', NODE_ENV: 'production' });
    expect(env.PORT).toBe(8080);
    expect([isDev, isProd]).toEqual([false, true]);
  });

  it.each(Object.keys(REQUIRED))('refuses to start without %s', (key) => {
    const vars: Record<string, string> = { ...REQUIRED };
    delete vars[key];
    expect(() => load(vars)).toThrow('exit 1');
    expect(printed.mock.calls.flat().join('\n')).toContain(key);
  });

  it.each([
    ['JWT_SECRET', 'x'.repeat(31)],
    ['ENCRYPTION_KEY', 'a'.repeat(63)],
    ['ENCRYPTION_KEY', 'g'.repeat(64)],
    ['PORT', '0'],
    ['PORT', 'http'],
    ['NODE_ENV', 'test'],
    ['LOG_LEVEL', 'verbose'],
  ])('refuses %s=%s', (key, value) => {
    expect(() => load({ ...REQUIRED, [key]: value })).toThrow('exit 1');
  });

  it('never prints the rejected secret', () => {
    expect(() => load({ ...REQUIRED, JWT_SECRET: 'too-short-secret' })).toThrow('exit 1');
    expect(printed.mock.calls.flat().join('\n')).not.toContain('too-short-secret');
  });
});
