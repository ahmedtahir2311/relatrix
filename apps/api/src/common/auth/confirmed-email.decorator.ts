import { SetMetadata } from '@nestjs/common';

/**
 * For routes that reach something outside the account: other servers, other
 * people or programs. On a server that sends email, only users who confirmed
 * their address may use them, so nobody does it in someone else's name.
 */
export const NEEDS_CONFIRMED_EMAIL_KEY = 'needsConfirmedEmail';
export const ConfirmedEmail = () => SetMetadata(NEEDS_CONFIRMED_EMAIL_KEY, true);
