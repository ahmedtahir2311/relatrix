import { Logger } from '@nestjs/common';

const sendMail = jest.fn();
const createTransport = jest.fn((_url: string) => ({ sendMail }));

const SMTP = { SMTP_URL: 'smtp://mail.test:25', EMAIL_FROM: 'Relatrix <hi@example.com>', WEB_APP_URL: 'https://app.example.com' };

/** The service as it starts with these settings, and everything it logs. */
async function load(isDev: boolean, env: object = { ...SMTP, SMTP_URL: undefined }) {
  jest.resetModules();
  jest.doMock('nodemailer', () => ({ createTransport }));
  jest.doMock('../../config/env', () => ({ isDev, env }));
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
      await service.sendWelcome('a@example.com', '<img src=x>');
      expect(sendMail.mock.calls[0][0].html).toContain('Hi &lt;img src=x&gt;,');
      expect(sendMail.mock.calls[0][0].html).toContain('https://app.example.com/dashboard');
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
      await service.sendWelcome('a@example.com', 'Ada');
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
});
