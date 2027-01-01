import type { User } from '@relatrix/contracts';
import type { User as UserRow } from '../../database/schema';
import { toIso } from '../../common/utils/dates';
import { env } from '../../config/env';

/** A server without SMTP_URL has no way to send the link, so it asks nobody. */
export function mustConfirmEmail(row: Pick<UserRow, 'emailVerifiedAt'>): boolean {
  return Boolean(env.SMTP_URL) && !row.emailVerifiedAt;
}

/** The account as the API returns it: never includes the password hash. */
export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatarUrl,
    mustConfirmEmail: mustConfirmEmail(row),
    pendingEmail: row.pendingEmail,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}
