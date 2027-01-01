import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Keep the developer's own .env out of these cases
jest.mock('dotenv', () => ({ config: jest.fn() }));

const REQUIRED = {
  DATABASE_URL: 'postgres://localhost/x',
  REDIS_URL: 'redis://localhost',
  JWT_SECRET: 's'.repeat(32),
  ENCRYPTION_KEY: 'aB'.repeat(32),
};

const EMAIL = {
  SMTP_URL: 'smtps://u:p@smtp.example.com:465',
  EMAIL_FROM: 'Relatrix <hi@example.com>',
  WEB_APP_URL: 'https://app.example.com',
};

const FILES = { FILES_DIR: '/data/files' };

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
      WEB_APP_URL: 'http://localhost:3000',
      EMAIL_FROM: 'Relatrix <no-reply@localhost>',
      FILES_DIR: '.files',
      S3_REGION: 'auto',
      GENERATION_MEMORY_MB: 2048,
      LOG_LEVEL: 'debug',
    });
    expect([isDev, isProd]).toEqual([true, false]);
  });

  it('coerces the port and derives isProd', () => {
    const { env, isDev, isProd } = load({ ...REQUIRED, ...EMAIL, ...FILES, PORT: '8080', NODE_ENV: 'production' });
    expect(env.PORT).toBe(8080);
    expect([isDev, isProd]).toEqual([false, true]);
  });

  it.each([['JWT_SECRET'], ['ENCRYPTION_KEY']])('refuses the example value of %s in production', (key) => {
    const example = readFileSync(join(__dirname, '../../.env.example'), 'utf8').match(new RegExp(`^${key}=(.+)$`, 'm'))![1];
    const vars = { ...REQUIRED, ...EMAIL, ...FILES, [key]: example };
    expect(() => load({ ...vars, NODE_ENV: 'production' })).toThrow('exit 1');
    expect(printed.mock.calls.join()).toContain('Still the example value');
    expect(load(vars).env).toMatchObject({ [key]: example });
  });

  it('logs less in production', () => {
    expect(load({ ...REQUIRED, ...EMAIL, ...FILES, NODE_ENV: 'production' }).env.LOG_LEVEL).toBe('info');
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
    ['SMTP_URL', 'http://smtp.example.com'],
    ['WEB_APP_URL', 'app.example.com'],
    ['LOG_LEVEL', 'verbose'],
    ['SENTRY_DSN', 'not-a-url'],
    ['S3_ACCESS_KEY_ID', 'only-half'],
    ['GENERATION_MEMORY_MB', '10'],
  ])('refuses %s=%s', (key, value) => {
    expect(() => load({ ...REQUIRED, [key]: value })).toThrow('exit 1');
  });

  it('production starts without a mail server, which users connect themselves', () => {
    expect(() => load({ ...REQUIRED, ...FILES, WEB_APP_URL: EMAIL.WEB_APP_URL, NODE_ENV: 'production' })).not.toThrow();
  });

  it.each(['WEB_APP_URL', 'EMAIL_FROM'])('production refuses to start with a mail server but no %s; staging does not', (key) => {
    const vars: Record<string, string> = { ...REQUIRED, ...EMAIL, ...FILES };
    delete vars[key];
    expect(() => load({ ...vars, NODE_ENV: 'staging' })).not.toThrow();
    expect(() => load({ ...vars, NODE_ENV: 'production' })).toThrow('exit 1');
    expect(printed.mock.calls.flat().join('\n')).toContain(key);
  });

  it('production needs a lasting place for files: a folder or a bucket', () => {
    const vars = { ...REQUIRED, ...EMAIL, NODE_ENV: 'production' };
    expect(() => load(vars)).toThrow('exit 1');
    expect(printed.mock.calls.flat().join('\n')).toContain('FILES_DIR');
    expect(() => load({ ...vars, S3_BUCKET: 'exports' })).not.toThrow();
  });

  it('never prints the rejected secret', () => {
    expect(() => load({ ...REQUIRED, JWT_SECRET: 'too-short-secret' })).toThrow('exit 1');
    expect(printed.mock.calls.flat().join('\n')).not.toContain('too-short-secret');
  });
});
