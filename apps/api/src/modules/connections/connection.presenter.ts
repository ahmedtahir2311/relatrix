import type { DbConnection } from '@relatrix/contracts';
import type { DbConnection as DbConnectionRow } from '../../database/schema';
import { toIso, toIsoOrNull } from '../../common/utils/dates';

/** Everything but the owner and the encrypted password. */
type ConnectionRow = Omit<DbConnectionRow, 'userId' | 'passwordEncrypted'>;

export function toDbConnection(row: ConnectionRow): DbConnection {
  return {
    id: row.id,
    name: row.name,
    dialect: row.dialect,
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    ssl: row.ssl,
    sslAllowSelfSigned: row.sslAllowSelfSigned,
    status: row.status,
    lastTestedAt: toIsoOrNull(row.lastTestedAt),
    lastError: row.lastError,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}
