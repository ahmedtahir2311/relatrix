import { env } from '../../config/env';
import { mustConfirmEmail } from './user.presenter';

it('asks for a confirmed email only where one can be sent', () => {
  const original = env.SMTP_URL;
  try {
    env.SMTP_URL = undefined;
    expect(mustConfirmEmail({ emailVerifiedAt: null })).toBe(false);
    env.SMTP_URL = 'smtp://mail.test';
    expect(mustConfirmEmail({ emailVerifiedAt: null })).toBe(true);
    expect(mustConfirmEmail({ emailVerifiedAt: new Date() })).toBe(false);
  } finally {
    env.SMTP_URL = original;
  }
});
