import type { AiIntegration, Integrations, SandboxIntegration } from '@relatrix/contracts';
import { env } from '../../config/env';
import type { Integration } from '../../database/schema';

export function toIntegrations(rows: Integration[]): Integrations {
  const ai = rows.find((r) => r.kind === 'ai');
  const sandbox = rows.find((r) => r.kind === 'sandbox');
  return {
    ai: ai ? toAi(ai) : null,
    sandbox: sandbox ? toSandbox(sandbox) : null,
    // Only whether they are set, never to what
    server: {
      sandbox: env.SANDBOX_DATABASE_URL !== undefined,
      email: env.SMTP_URL !== undefined,
      errorTracking: env.SENTRY_DSN !== undefined,
    },
  };
}

function toAi({ details, savedAt }: Integration): AiIntegration {
  const { provider, keyEnd } = details as AiIntegration;
  return { provider, keyEnd, savedAt: savedAt.toISOString() };
}

function toSandbox({ details, savedAt }: Integration): SandboxIntegration {
  const { host, port, username, ssl } = details as SandboxIntegration;
  return { host, port, username, ssl, savedAt: savedAt.toISOString() };
}
