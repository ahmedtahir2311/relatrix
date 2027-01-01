import { Logger } from '@nestjs/common';

const sendMail = jest.fn();
const close = jest.fn();
const createTransport = jest.fn((_to: unknown) => ({ sendMail, close }));
const OWN = { host: 'smtp.own.test', address: '203.0.113.9', port: 587, username: 'me', password: 'mail-secret', from: 'me@own.test' };

const SMTP = { SMTP_URL: 'smtp://mail.test:25', EMAIL_FROM: 'Relatrix <hi@example.com>', WEB_APP_URL: 'https://app.example.com' };

/** The service as it starts with these settings, and everything it logs. */
async function load(isDev: boolean, env: object = { ...SMTP, SMTP_URL: undefined }) {
  jest.resetModules();
  jest.doMock('nodemailer', () => ({ createTransport }));
  jest.doMock('../../config/env', () => ({ isDev, env, allowsLocalServers: false }));
  const { EmailService } = await import('./email.service');
  const service = new EmailService();
  // jest.resetModules gives the service its own copy of @nestjs/common
  const logger = (service as unknown as { logger: Logger }).logger;
  const lines: string[] = [];
  for (const level of ['log', 'warn', 'error'] as const) logger[level] = (m: string) => void lines.push(`${level}: ${m}`);
  return { service, output: () => lines.join('\n') };
}

describe('EmailService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('with SMTP', () => {
    it('sends a reset link to the web app, as text and HTML', async () => {
      const { service, output } = await load(false, SMTP);
      await service.sendPasswordReset('a@example.com', 'tok123');
      expect(createTransport).toHaveBeenCalledWith(SMTP.SMTP_URL);
      const mail = sendMail.mock.calls[0][0];
      expect(mail).toMatchObject({ from: SMTP.EMAIL_FROM, to: 'a@example.com', subject: 'Reset your Relatrix password' });
      for (const body of [mail.text, mail.html]) expect(body).toContain('https://app.example.com/reset-password?token=tok123');
      expect(output()).toBe('');
    });

    it('escapes the name in HTML', async () => {
      const { service } = await load(false, SMTP);
      await service.sendConfirmation('a@example.com', 'tok123', '<img src=x>', true);
      expect(sendMail.mock.calls[0][0].html).toContain('Hi &lt;img src=x&gt;,');
      expect(sendMail.mock.calls[0][0].html).toContain('https://app.example.com/confirm-email?token=tok123');
    });

    it('says what the link is for: a new account, or a new address', async () => {
      const { service } = await load(false, SMTP);
      expect(service.canSend).toBe(true);
      await service.sendConfirmation('a@example.com', 'tok123', 'Ada', true);
      await service.sendConfirmation('b@example.com', 'tok123', 'Ada', false);
      expect(sendMail.mock.calls.map(([mail]) => mail.subject)).toEqual(['Welcome to Relatrix: confirm your email', 'Confirm your new email for Relatrix']);
    });

    it('logs a failure without the token, and does not throw', async () => {
      sendMail.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
      const { service, output } = await load(false, SMTP);
      await expect(service.sendPasswordReset('a@example.com', 'tok123')).resolves.toBeUndefined();
      expect(output()).toContain('ECONNREFUSED');
      expect(output()).not.toContain('tok123');
    });
  });

  describe('without SMTP', () => {
    it('prints the email in development', async () => {
      const { service, output } = await load(true);
      await service.sendPasswordReset('a@example.com', 'tok123');
      await service.sendConfirmation('a@example.com', 'tok123', 'Ada', true);
      expect(service.canSend).toBe(false);
      expect(output()).toContain('Email to a@example.com');
      expect(output()).toContain('/reset-password?token=tok123');
      expect(output()).toContain('Hi Ada,');
      expect(sendMail).not.toHaveBeenCalled();
    });

    it('elsewhere warns, without the token', async () => {
      const { service, output } = await load(false);
      await service.sendPasswordReset('a@example.com', 'tok123');
      expect(output()).toContain('warn: "Reset your Relatrix password" was not sent');
      expect(output()).not.toContain('tok123');
    });
  });

  describe("with the user's own server", () => {
    it('dials the checked address, with TLS and the name for the certificate', async () => {
      const { service } = await load(false, SMTP);
      await service.sendPasswordReset('a@example.com', 'tok123', OWN);
      expect(createTransport).toHaveBeenLastCalledWith(
        expect.objectContaining({ host: OWN.address, port: 587, secure: false, requireTLS: true, tls: { servername: OWN.host }, auth: { user: 'me', pass: 'mail-secret' } }),
      );
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(sendMail.mock.calls[0][0]).toMatchObject({ from: { address: OWN.from }, to: 'a@example.com' });
      expect(close).toHaveBeenCalled();
    });

    it('goes through ours when theirs fails, and logs no secret', async () => {
      sendMail.mockRejectedValueOnce(new Error('down'));
      const { service, output } = await load(false, SMTP);
      await service.sendPasswordReset('a@example.com', 'tok123', OWN);
      expect(sendMail).toHaveBeenCalledTimes(2);
      expect(sendMail.mock.calls[1][0].from).toBe(SMTP.EMAIL_FROM);
      expect(output()).not.toMatch(/tok123|mail-secret/);
    });

    it.each([['EAUTH', /did not accept this user name/], ['ESOCKET', /Could not connect safely to smtp.own.test on port 587/], ['EENVELOPE', /refused to send from/], ['EOTHER', /nothing was saved/]])('says why a test fails: %s', async (code, text) => {
      sendMail.mockRejectedValueOnce(Object.assign(new Error('internal detail'), { code }));
      const { service } = await load(false, SMTP);
      const err = (await service.sendTest('a@example.com', OWN).catch((e) => e)) as Error;
      expect(err.message).toMatch(text);
      expect(err.message).not.toContain('internal detail');
    });
  });
});
