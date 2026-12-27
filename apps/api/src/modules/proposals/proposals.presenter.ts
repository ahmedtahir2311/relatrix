import type { Proposal } from '@relatrix/contracts';
import { toIso, toIsoOrNull } from '../../common/utils/dates';
import type { ProposalRow } from '../../database/schema';

export function toProposal({ id, schemaId, keyName, change, status, createdAt, decidedAt }: ProposalRow): Proposal {
  return {
    id,
    schemaId,
    from: keyName,
    summary: change.summary,
    sql: change.sql,
    fakeData: change.fakeData.map(({ table, column, values, provider }) => ({ table, column, values, provider })),
    status,
    createdAt: toIso(createdAt),
    decidedAt: toIsoOrNull(decidedAt),
  };
}
