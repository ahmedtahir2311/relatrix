import { z } from 'zod';

/** What a user can connect to their account. */
export const INTEGRATION_KINDS = ['ai', 'sandbox'] as const;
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

/** GET /integrations */
export interface Integrations {
  ai: AiIntegration | null;
  sandbox: SandboxIntegration | null;
  /** What whoever runs the server has set up for everyone. */
  server: { sandbox: boolean; email: boolean; errorTracking: boolean };
}

/** DELETE /integrations/:kind */
export interface DeletedIntegration {
  kind: IntegrationKind;
}
