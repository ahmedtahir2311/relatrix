import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import { MAX_PENDING_PROPOSALS, applyProposal, type DdlLine, type ProposedChange } from '@relatrix/contracts';
import { DrizzleService } from '../../database/drizzle.service';
import { proposals, schemas, type AccessKeyRow, type ProposalRow } from '../../database/schema';
import { SchemasService, toSchema } from '../schemas';

@Injectable()
export class ProposalsService {
  constructor(
    private readonly db: DrizzleService,
    private readonly schemas: SchemasService,
  ) {}

  /** Keeps a change for the user to look at. The design stays as it is. */
  async propose(key: AccessKeyRow, schemaId: string, change: ProposedChange): Promise<{ proposal: ProposalRow; lines: DdlLine[] }> {
    const { changed, lines } = applyProposal(toSchema(await this.schemas.getFullSchema(schemaId, key.userId)), change);
    if (!changed) {
      const why = lines.filter((l) => l.type !== 'ok').map((l) => l.message).join('\n');
      throw new BadRequestException(`Nothing in this fits the schema as it is now.\n${why}`.trim());
    }
    const [{ waiting }] = await this.db.db.select({ waiting: count() }).from(proposals).where(and(eq(proposals.schemaId, schemaId), eq(proposals.status, 'pending')));
    if (waiting >= MAX_PENDING_PROPOSALS) throw new BadRequestException(`${waiting} proposals for this schema already wait for an answer. Ask the user to look at those first.`);
    const [proposal] = await this.db.db.insert(proposals).values({ schemaId, accessKeyId: key.id, keyName: key.name, change }).returning();
    return { proposal, lines };
  }

  async pending(schemaId: string, userId: string): Promise<ProposalRow[]> {
    await this.schemas.assertOwnership(schemaId, userId);
    return this.db.db.select().from(proposals).where(and(eq(proposals.schemaId, schemaId), eq(proposals.status, 'pending'))).orderBy(asc(proposals.createdAt));
  }

  /** What became of the latest proposals a key made for a schema. */
  recentOf(key: AccessKeyRow, schemaId: string): Promise<ProposalRow[]> {
    return this.db.db.select().from(proposals).where(and(eq(proposals.schemaId, schemaId), eq(proposals.accessKeyId, key.id))).orderBy(desc(proposals.createdAt)).limit(20);
  }

  async decide(id: string, userId: string, accept: boolean): Promise<ProposalRow> {
    const [found] = await this.db.db
      .select({ status: proposals.status })
      .from(proposals)
      .innerJoin(schemas, eq(schemas.id, proposals.schemaId))
      .where(and(eq(proposals.id, id), eq(schemas.userId, userId)));
    if (!found) throw new NotFoundException('Proposal not found');
    const [decided] = await this.db.db
      .update(proposals)
      .set({ status: accept ? 'accepted' : 'refused', decidedAt: new Date() })
      .where(and(eq(proposals.id, id), eq(proposals.status, 'pending')))
      .returning();
    if (!decided) throw new ConflictException('This proposal already has an answer');
    return decided;
  }
}
