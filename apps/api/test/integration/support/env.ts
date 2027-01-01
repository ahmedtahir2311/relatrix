import { tmpdir } from 'os';
import { join } from 'path';

// The integration tests' own database and Redis. They default to the services
// in infra/compose/dev.yml, but never to the databases development uses.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:password@localhost:5432/relatrix_test';
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15';

// A server of its own: users' SQL runs there. pnpm services:up starts one
process.env.SANDBOX_DATABASE_URL = process.env.TEST_SANDBOX_URL ?? 'postgresql://postgres:password@localhost:5440/postgres';

// Not development: that would start the pino-pretty worker thread
process.env.NODE_ENV = 'staging';
process.env.LOG_LEVEL = 'fatal';
process.env.JWT_SECRET = 'test-jwt-secret-used-only-in-integration-tests!';
process.env.JWT_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.ENCRYPTION_KEY = 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890';
// So that new users have to confirm their address. Nothing is sent: see startApp
process.env.SMTP_URL = 'smtp://127.0.0.1:1';
process.env.EMAIL_FROM = 'Relatrix <test@example.com>';
process.env.FILES_DIR = join(tmpdir(), 'relatrix-test-files');
process.env.CORS_ORIGINS = 'http://localhost:3000';
