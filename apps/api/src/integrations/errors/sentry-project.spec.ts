import { createServer, type Server } from 'http';
import * as http from 'http';
import type { AddressInfo } from 'net';
import { resolveUserHost } from '../target-db/server-address';
import { checkSentry, parseDsn, sendToSentry, toEnvelope } from './sentry-project';

// Plain HTTP stands in for HTTPS, so that the test needs no certificate
jest.mock('https', () => ({ request: jest.fn((...args: Parameters<typeof http.request>) => http.request(...args)) }));
jest.mock('../target-db/server-address', () => ({ resolveUserHost: jest.fn() }));
const resolve = resolveUserHost as jest.Mock;

describe('a user\'s Sentry project', () => {
  let server: Server;
  let dsn: string;
  let status = 200;
  const got: Array<{ url?: string; headers: http.IncomingHttpHeaders; lines: Record<string, unknown>[] }> = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        got.push({ url: req.url, headers: req.headers, lines: body.split('\n').map((l) => JSON.parse(l)) });
        res.writeHead(status, { Location: 'http://127.0.0.1/' }).end('private text');
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    dsn = `https://abc123@sentry.test:${(server.address() as AddressInfo).port}/42`;
  });
  beforeEach(() => {
    got.length = 0;
    status = 200;
    resolve.mockReset().mockResolvedValue('127.0.0.1');
  });
  afterAll(() => new Promise((r) => server.close(r)));

  it('reads a DSN, also one in a folder', () => {
    expect(parseDsn('https://k@o1.ingest.sentry.io/42')).toEqual({ host: 'o1.ingest.sentry.io', port: 443, path: '/api/42/envelope/', key: 'k', projectId: '42' });
    expect(parseDsn('https://k@x.test:9000/sub/7')).toMatchObject({ port: 9000, path: '/sub/api/7/envelope/', projectId: '7' });
  });

  it('sends an event to the checked address, under the name in the DSN', async () => {
    await expect(sendToSentry(dsn, { type: 'Lab run failed', message: 'no table\n"x"', where: 'lab queries' })).resolves.toBe(200);
    expect(resolve).toHaveBeenCalledWith('sentry.test');
    expect(got[0].url).toBe('/api/42/envelope/');
    expect(got[0].headers.host).toMatch(/^sentry\.test:/);
    expect(got[0].headers['x-sentry-auth']).toContain('sentry_key=abc123');
    expect(got[0].lines[1]).toEqual({ type: 'event' });
    expect(got[0].lines[2]).toMatchObject({ event_id: got[0].lines[0].event_id, level: 'error', transaction: 'lab queries', exception: { values: [{ type: 'Lab run failed', value: 'no table\n"x"' }] } });
  });

  it('does not call an address that the guard refuses', async () => {
    resolve.mockRejectedValue(new Error('private'));
    await expect(sendToSentry(dsn, { type: 'x', message: 'x', where: 'x' })).rejects.toThrow('private');
    expect(got).toHaveLength(0);
  });

  it.each([[403, /did not accept this DSN/], [302, /did not accept this DSN/], [429, /quota/]])('explains a %i, and never shows the answer', async (answer, text) => {
    status = answer;
    const err = (await checkSentry(dsn).catch((e) => e)) as Error;
    expect(err.message).toMatch(text);
    expect(err.message).not.toContain('private text');
    expect(got).toHaveLength(1);
  });

  it('accepts a project that takes the test event', async () => {
    await expect(checkSentry(dsn)).resolves.toBeUndefined();
    expect(got[0].lines[2]).toMatchObject({ level: 'info' });
  });

  it('adds a stack only when there is one', () => {
    expect(toEnvelope({ type: 'a', message: 'b', where: 'c' })).not.toContain('extra');
    expect(toEnvelope({ type: 'a', message: 'b', where: 'c', stack: 'at x' })).toContain('"extra":{"stack":"at x"}');
  });
});
