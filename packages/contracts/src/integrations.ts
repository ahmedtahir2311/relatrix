import { z } from 'zod';
import { emailSchema } from './auth';

/** What a user can connect to their account. */
export const INTEGRATION_KINDS = ['ai', 'sandbox', 'email', 'errors'] as const;
export type IntegrationKind = (typeof INTEGRATION_KINDS)[number];

export const AI_PROVIDERS = ['anthropic', 'openai'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const saveAiIntegrationSchema = z.object({
  provider: z.enum(AI_PROVIDERS),
  // It is sent in a header, so nothing but visible ASCII
  apiKey: z.string().trim().min(20, 'That is too short to be an API key').max(300, 'Max 300 characters').regex(/^[\x21-\x7e]+$/, 'An API key has no spaces or special letters'),
});
export type SaveAiIntegrationRequest = z.input<typeof saveAiIntegrationSchema>;
export type SaveAiIntegrationDto = z.output<typeof saveAiIntegrationSchema>;

export const saveSandboxIntegrationSchema = z.object({
  url: z
    .string()
    .trim()
    .max(1000, 'Max 1000 characters')
    .pipe(z.url({ protocol: /^postgres(ql)?$/, error: 'Use an address like postgresql://user:password@host:5432/postgres' }))
    .pipe(z.string().regex(/^\w+:\/\/[^:@/]+:[^@/]+@/, 'The address needs a user name and a password')),
});
export type SaveSandboxIntegrationRequest = z.input<typeof saveSandboxIntegrationSchema>;
export type SaveSandboxIntegrationDto = z.output<typeof saveSandboxIntegrationSchema>;

/** A mail server of the user's own. Their password resets go through it. */
export const saveEmailIntegrationSchema = z.object({
  host: z.string().trim().toLowerCase().max(253, 'Max 253 characters').regex(/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/, 'Use an address like smtp.example.com'),
  port: z.coerce.number('Enter a port number').int('Enter a port number').min(1, 'Enter a port number').max(65535, 'Max 65535').default(587),
  username: z.string().trim().min(1, 'The user name is required').max(320, 'Max 320 characters'),
  password: z.string().min(1, 'The password is required').max(1000, 'Max 1000 characters'),
  from: emailSchema.max(320, 'Max 320 characters'),
  /** Of the Relatrix account: whoever controls this can read its reset links. */
  accountPassword: z.string().min(1, 'Your Relatrix password is required').max(128, 'Max 128 characters'),
});
export type SaveEmailIntegrationRequest = z.input<typeof saveEmailIntegrationSchema>;
export type SaveEmailIntegrationDto = z.output<typeof saveEmailIntegrationSchema>;

/** A Sentry project of the user's own, by its DSN. */
export const saveErrorsIntegrationSchema = z.object({
  dsn: z
    .string()
    .trim()
    .max(500, 'Max 500 characters')
    .regex(/^https:\/\/[a-z0-9]+(:[a-z0-9]+)?@[a-z0-9.-]+(:\d{1,5})?(\/[\w-]+)*\/\d+$/i, 'Use a DSN like https://key@o0.ingest.sentry.io/0'),
});
export type SaveErrorsIntegrationRequest = z.input<typeof saveErrorsIntegrationSchema>;
export type SaveErrorsIntegrationDto = z.output<typeof saveErrorsIntegrationSchema>;

/** POST /integrations/errors/reports: a crash in the user's browser, for their own Sentry project. */
export const reportCrashSchema = z.object({
  name: z.string().min(1).max(100),
  message: z.string().max(2000),
  stack: z.string().max(10_000).optional(),
  /** The path of the page, without its query. */
  page: z.string().max(500).regex(/^\/[^?#]*$/),
});
export type ReportCrashRequest = z.input<typeof reportCrashSchema>;
export type ReportCrashDto = z.output<typeof reportCrashSchema>;

export const integrationKindSchema = z.enum(INTEGRATION_KINDS);

// ── Responses ────────────────────────────────────────────────────────────────

/** The key itself never leaves the server again. */
export interface AiIntegration {
  provider: AiProvider;
  /** The last four characters, to tell keys apart. */
  keyEnd: string;
  savedAt: string;
}

/** The password never leaves the server again. */
export interface SandboxIntegration {
  host: string;
  port: number;
  username: string;
  ssl: boolean;
  savedAt: string;
}

/** The password never leaves the server again. */
export interface EmailIntegration {
  host: string;
  port: number;
  username: string;
  from: string;
  savedAt: string;
}

/** The key never leaves the server again. */
export interface ErrorsIntegration {
  host: string;
  projectId: string;
  savedAt: string;
}

/** GET /integrations */
export interface Integrations {
  ai: AiIntegration | null;
  sandbox: SandboxIntegration | null;
  email: EmailIntegration | null;
  errors: ErrorsIntegration | null;
  /** What whoever runs the server has set up for everyone. */
  server: { sandbox: boolean; email: boolean; errorTracking: boolean };
}

/** DELETE /integrations/:kind */
export interface DeletedIntegration {
  kind: IntegrationKind;
}
