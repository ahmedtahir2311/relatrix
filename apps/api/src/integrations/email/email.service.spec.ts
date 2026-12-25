import { Logger } from '@nestjs/common';

async function load(isDev: boolean) {
  jest.resetModules();
  jest.doMock('../../config/env', () => ({ isDev }));
  const { EmailService } = await import('./email.service');
  return new EmailService();
}

describe('EmailService', () => {
  let log: jest.SpyInstance;
  let warn: jest.SpyInstance;
  const output = () => [...log.mock.calls, ...warn.mock.calls].flat().join('\n');

  beforeEach(() => {
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  // jest.resetModules gives the service its own copy of @nestjs/common
  async function capture(isDev: boolean) {
    const service = await load(isDev);
    const logger = (service as unknown as { logger: Logger }).logger;
    logger.log = log as never;
    logger.warn = warn as never;
    return service;
  }

  it('prints the reset link in development', async () => {
    await (await capture(true)).sendPasswordReset('a@example.com', 'tok123');
    expect(output()).toContain('a@example.com');
    expect(output()).toContain('/reset-password?token=tok123');
  });

  it('never writes the reset token to a production log', async () => {
    await (await capture(false)).sendPasswordReset('a@example.com', 'tok123');
    expect(warn).toHaveBeenCalled();
    expect(output()).not.toContain('tok123');
  });

  it('sends a welcome message only in development', async () => {
    await (await capture(true)).sendWelcome('a@example.com', 'Ada');
    expect(output()).toContain('Ada <a@example.com>');
    log.mockClear();
    await (await capture(false)).sendWelcome('a@example.com', 'Ada');
    expect(log).not.toHaveBeenCalled();
  });
});
