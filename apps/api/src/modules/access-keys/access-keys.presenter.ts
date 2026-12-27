import type { AccessKey, AccessLogEntry } from '@relatrix/contracts';
import { toIso, toIsoOrNull } from '../../common/utils/dates';
import type { AccessLogRow } from '../../database/schema';
import type { AccessKeyView, Named } from './access-keys.service';

const named = ({ id, name }: Named): Named => ({ id, name });

export function toAccessKey(key: AccessKeyView): AccessKey {
  return {
    id: key.id,
    name: key.name,
    keyEnd: key.keyEnd,
    status: key.status,
    schemas: key.schemas && key.schemas.map(named),
    canPropose: key.canPropose,
    canGenerate: key.canGenerate,
    connections: key.connections.map(named),
    createdAt: toIso(key.createdAt),
    expiresAt: toIsoOrNull(key.expiresAt),
    lastUsedAt: toIsoOrNull(key.lastUsedAt),
  };
}

export function toAccessLogEntry({ id, keyName, tool, detail, ok, createdAt }: AccessLogRow): AccessLogEntry {
  return { id, keyName, tool, detail, ok, createdAt: toIso(createdAt) };
}
