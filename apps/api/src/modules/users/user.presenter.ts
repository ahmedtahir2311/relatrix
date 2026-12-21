import type { User } from '@relatrix/contracts';
import type { User as UserRow } from '../../database/schema';
import { toIso } from '../../common/utils/dates';

/** The account as the API returns it: never includes the password hash. */
export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatarUrl,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}
