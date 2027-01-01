import { randomUUID } from 'crypto';
import { request } from 'https';
import { isIP } from 'net';
import { BadRequestException } from '@nestjs/common';
import type { UserError } from '../../common/error-tracking';
import { resolveUserHost } from '../target-db/server-address';

const TIMEOUT_MS = 10_000;

/** What a DSN says: which project, where, and the key that may add to it. */
export function parseDsn(dsn: string): { host: string; port: number; path: string; key: string; projectId: string } {
  const url = new URL(dsn);
  const parts = url.pathname.split('/').filter(Boolean);
  const projectId = parts.pop()!;
  return { host: url.hostname, port: Number(url.port || 443), path: `/${[...parts, 'api', projectId, 'envelope'].join('/')}/`, key: url.username, projectId };
}

/**
 * Adds one event to a Sentry project that a user connected. Not with the SDK:
 * that one is for our own errors, and would dial whatever the DSN names.
 * Returns the status; throws when the address can't be reached or isn't allowed.
 */
export async function sendToSentry(dsn: string, error: UserError): Promise<number> {
  const { host, port, path, key } = parseDsn(dsn);
  const address = await resolveUserHost(host);
  const body = toEnvelope(error);
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: address,
        port,
        path,
        method: 'POST',
        ...(isIP(host) ? {} : { servername: host }),
        headers: {
          Host: port === 443 ? host : `${host}:${port}`,
          'Content-Type': 'application/x-sentry-envelope',
          'Content-Length': Buffer.byteLength(body),
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=relatrix/1.0, sentry_key=${key}`,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      (res) => {
        // The answer's text is of no use, and never shown
        res.destroy();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

/** Throws, in words for the user, unless the project takes an event. */
export async function checkSentry(dsn: string): Promise<void> {
  let status: number;
  try {
    status = await sendToSentry(dsn, { type: 'Connected', message: 'Relatrix can report errors to this project', where: 'Integrations', level: 'info' });
  } catch (err) {
    if (err instanceof BadRequestException) throw err;
    throw new BadRequestException(`Could not reach ${parseDsn(dsn).host}. Check the DSN.`);
  }
  if (status === 429) throw new BadRequestException('This Sentry project takes no more events right now. Check its quota, then try again.');
  if (status < 200 || status > 299) throw new BadRequestException('Sentry did not accept this DSN. Check that you copied all of it.');
}

/** https://develop.sentry.dev/sdk/data-model/envelopes/ */
export function toEnvelope({ type, message, where, stack, level = 'error' }: UserError): string {
  const event_id = randomUUID().replace(/-/g, '');
  const event = {
    event_id,
    timestamp: new Date().toISOString(),
    platform: 'other',
    logger: 'relatrix',
    level,
    transaction: where,
    exception: { values: [{ type, value: message }] },
    ...(stack && { extra: { stack } }),
  };
  return [{ event_id, sent_at: event.timestamp }, { type: 'event' }, event].map((line) => JSON.stringify(line)).join('\n');
}
