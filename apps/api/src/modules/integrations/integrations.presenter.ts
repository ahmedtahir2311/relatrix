import type { AiIntegration, EmailIntegration, ErrorsIntegration, Integrations, SandboxIntegration } from '@relatrix/contracts';
import { env } from '../../config/env';
import type { Integration } from '../../database/schema';

export function toIntegrations(rows: Integration[]): Integrations {
  const ai = rows.find((r) => r.kind === 'ai');
  const sandbox = rows.find((r) => r.kind === 'sandbox');
  const email = rows.find((r) => r.kind === 'email');
  const errors = rows.find((r) => r.kind === 'errors');
  return {
    ai: ai ? toAi(ai) : null,
    sandbox: sandbox ? toSandbox(sandbox) : null,
    email: email ? toEmail(email) : null,
    errors: errors ? toErrors(errors) : null,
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

function toEmail({ details, savedAt }: Integration): EmailIntegration {
  const { host, port, username, from } = details as EmailIntegration;
  return { host, port, username, from, savedAt: savedAt.toISOString() };
}

function toErrors({ details, savedAt }: Integration): ErrorsIntegration {
  const { host, projectId } = details as ErrorsIntegration;
  return { host, projectId, savedAt: savedAt.toISOString() };
}
