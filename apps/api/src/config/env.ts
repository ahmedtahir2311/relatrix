import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

  /**
   * A PostgreSQL server for throwaway databases, as a superuser. Users' SQL
   * runs there, so it must not be the server that holds Relatrix's own data.
   * Without it, rehearsals, query tests and tenant checks are switched off.
   */
  SANDBOX_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).optional(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // 64 hex chars = 32 bytes for AES-256, used to encrypt stored DB connection
  // passwords. No default: a weak/predictable key here defeats the encryption
  // entirely, so every environment must set its own via `openssl rand -hex 32`.
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be exactly 64 hex characters'),

  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  /** Where the web app runs. Links in emails point here. */
  WEB_APP_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:3000'),

  // Any SMTP server, e.g. smtps://user:password@smtp.example.com:465.
  // Optional: users connect their own on the Integrations page. This one is for
  // those who didn't, and asks new users to confirm their address. Without it
  // nobody is asked, and development prints emails to the log.
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  EMAIL_FROM: z.string().min(1).default('Relatrix <no-reply@localhost>'),

  /** Where whoever runs the server sees its unexpected errors. Users connect their own. */
  SENTRY_DSN: z.url({ protocol: /^https$/ }).optional(),

  /**
   * Where generated files are kept: a folder on this machine, or a bucket of
   * Amazon S3 or a service like it. S3_ENDPOINT is for the services like it.
   */
  FILES_DIR: z.string().min(1).default('.files'),
  S3_BUCKET: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).default('auto'),
  S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),

  /** The most memory one generation job may use. The largest needs about 1 GB. */
  GENERATION_MEMORY_MB: z.coerce.number().int().min(256).default(2048),

  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
    .default(process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
}).superRefine((vars, ctx) => {
  if (vars.SANDBOX_DATABASE_URL && URL.canParse(vars.DATABASE_URL) && new URL(vars.SANDBOX_DATABASE_URL).host === new URL(vars.DATABASE_URL).host) {
    ctx.addIssue({ code: 'custom', path: ['SANDBOX_DATABASE_URL'], message: "Must be another server than DATABASE_URL: users' SQL runs on it" });
  }
  if (!vars.S3_ACCESS_KEY_ID !== !vars.S3_SECRET_ACCESS_KEY) {
    ctx.addIssue({ code: 'custom', path: ['S3_SECRET_ACCESS_KEY'], message: 'Set S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY together' });
  }
  if (vars.NODE_ENV !== 'production') return;
  // The values in .env.example are public: with them, anyone could sign in as anyone
  if (vars.JWT_SECRET.startsWith('change-me')) ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'Still the example value. Make one with pnpm secrets:gen' });
  if (/^0+$/.test(vars.ENCRYPTION_KEY)) ctx.addIssue({ code: 'custom', path: ['ENCRYPTION_KEY'], message: 'Still the example value. Make one with pnpm secrets:gen' });
  // The default folder is inside the container, and is gone with the next version
  if (!vars.S3_BUCKET && !process.env.FILES_DIR) {
    ctx.addIssue({ code: 'custom', path: ['FILES_DIR'], message: 'Set S3_BUCKET, or FILES_DIR to a folder that outlives the container' });
  }
  // Its default would only show up as links in emails that lead nowhere
  if (!process.env.WEB_APP_URL) ctx.addIssue({ code: 'custom', path: ['WEB_APP_URL'], message: 'WEB_APP_URL is required in production' });
  if (vars.SMTP_URL && !process.env.EMAIL_FROM) ctx.addIssue({ code: 'custom', path: ['EMAIL_FROM'], message: 'Set EMAIL_FROM together with SMTP_URL' });
});

export type Env = z.infer<typeof envSchema>;

function validateEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const formatted = z.flattenError(result.error).fieldErrors;
    console.error('\n❌  Invalid environment variables:\n');
    Object.entries(formatted).forEach(([key, errors]) => {
      console.error(`  ${key}: ${errors?.join(', ')}`);
    });
    console.error('\nCheck your .env file against .env.example\n');
    process.exit(1);
  }

  return result.data;
}

export const env = validateEnv();

export const isDev = env.NODE_ENV === 'development';
export const isProd = env.NODE_ENV === 'production';

/**
 * Whether a user may point Relatrix at a server on its own machine or network.
 * Only where NODE_ENV says development in so many words: a server that forgot
 * to set it must not open its network to its users.
 */
export const allowsLocalServers = process.env.NODE_ENV === 'development';
