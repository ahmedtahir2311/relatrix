import { createHash, randomBytes } from 'crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { ACCESS_KEY_PREFIX, MAX_ACCESS_KEYS, type AccessKeyStatus, type CreateAccessKeyDto } from '@relatrix/contracts';
import { Paginated } from '../../common/paginated';
import { DrizzleService } from '../../database/drizzle.service';
import { accessKeys, accessLog, dbConnections, schemas, users, type AccessKeyRow, type AccessLogRow } from '../../database/schema';

const DAY = 86_400_000;
const LOG_DAYS = 90;
/** Writing it on every call would make reads as slow as writes. */
const LAST_USED_EVERY = 60_000;

export interface Named {
  id: string;
  name: string;
}
export type AccessKeyView = AccessKeyRow & { status: AccessKeyStatus; schemas: Named[] | null; connections: Named[] };

const hash = (key: string): string => createHash('sha256').update(key).digest('hex');

function statusOf(key: AccessKeyRow, tokenVersion: number): AccessKeyStatus {
  if (key.tokenVersion !== tokenVersion) return 'ended';
  return key.expiresAt && key.expiresAt <= new Date() ? 'expired' : 'active';
}

@Injectable()
export class AccessKeysService {
  constructor(private readonly db: DrizzleService) {}

  async list(userId: string): Promise<AccessKeyView[]> {
    const [keys, ownSchemas, ownConnections, [{ tokenVersion }]] = await Promise.all([
      this.db.db.select().from(accessKeys).where(eq(accessKeys.userId, userId)).orderBy(desc(accessKeys.createdAt)),
      this.db.db.select({ id: schemas.id, name: schemas.name }).from(schemas).where(eq(schemas.userId, userId)),
      this.db.db.select({ id: dbConnections.id, name: dbConnections.name }).from(dbConnections).where(eq(dbConnections.userId, userId)),
      this.db.db.select({ tokenVersion: users.tokenVersion }).from(users).where(eq(users.id, userId)),
    ]);
    return keys.map((key) => ({
      ...key,
      status: statusOf(key, tokenVersion),
      // Those deleted since are gone from here too
      schemas: key.schemaIds && ownSchemas.filter((s) => key.schemaIds!.includes(s.id)),
      connections: ownConnections.filter((c) => key.connectionIds.includes(c.id)),
    }));
  }

  /** The key is in the answer, and nowhere else after that. */
  async create(userId: string, dto: CreateAccessKeyDto): Promise<{ key: string; view: AccessKeyView }> {
    const schemaIds = dto.schemaIds && [...new Set(dto.schemaIds)];
    const connectionIds = [...new Set(dto.connectionIds)];
    if (schemaIds) await this.assertOwned(schemas, userId, schemaIds, 'Schema not found');
    await this.assertOwned(dbConnections, userId, connectionIds, 'Connection not found');
    const [{ total }] = await this.db.db.select({ total: count() }).from(accessKeys).where(eq(accessKeys.userId, userId));
    if (total >= MAX_ACCESS_KEYS) throw new BadRequestException(`You have ${MAX_ACCESS_KEYS} keys. Delete one you no longer use first.`);

    const key = ACCESS_KEY_PREFIX + randomBytes(32).toString('base64url');
    const [{ tokenVersion }] = await this.db.db.select({ tokenVersion: users.tokenVersion }).from(users).where(eq(users.id, userId));
    const [row] = await this.db.db
      .insert(accessKeys)
      .values({
        userId,
        name: dto.name,
        keyHash: hash(key),
        keyEnd: key.slice(-4),
        tokenVersion,
        schemaIds,
        canPropose: dto.canPropose,
        canGenerate: dto.canGenerate,
        connectionIds,
        expiresAt: dto.expiresInDays === null ? null : new Date(Date.now() + dto.expiresInDays * DAY),
      })
      .returning();
    return { key, view: (await this.list(userId)).find((k) => k.id === row.id)! };
  }

  async remove(id: string, userId: string): Promise<{ id: string }> {
    const [gone] = await this.db.db.delete(accessKeys).where(and(eq(accessKeys.id, id), eq(accessKeys.userId, userId))).returning({ id: accessKeys.id });
    if (!gone) throw new NotFoundException('Key not found');
    return gone;
  }

  /** The key a program sent, or undefined when it does not work, whatever the reason. */
  async verify(key: string): Promise<AccessKeyRow | undefined> {
    if (!key.startsWith(ACCESS_KEY_PREFIX)) return undefined;
    const [found] = await this.db.db
      .select({ key: accessKeys, tokenVersion: users.tokenVersion })
      .from(accessKeys)
      .innerJoin(users, eq(users.id, accessKeys.userId))
      .where(eq(accessKeys.keyHash, hash(key)));
    if (!found || statusOf(found.key, found.tokenVersion) !== 'active') return undefined;
    await this.markUsed(found.key);
    return found.key;
  }

  async record(key: AccessKeyRow, entry: { tool: string; detail: string; ok: boolean }): Promise<void> {
    await this.db.db.insert(accessLog).values({ userId: key.userId, keyName: key.name, ...entry, detail: entry.detail.slice(0, 500) });
  }

  async log(userId: string, offset: number, limit: number): Promise<Paginated<AccessLogRow>> {
    const where = eq(accessLog.userId, userId);
    const [rows, [{ total }]] = await Promise.all([
      this.db.db.select().from(accessLog).where(where).orderBy(desc(accessLog.createdAt), desc(accessLog.id)).limit(limit).offset(offset),
      this.db.db.select({ total: count() }).from(accessLog).where(where),
    ]);
    return new Paginated(rows, { total, offset, limit });
  }

  private async markUsed(key: AccessKeyRow): Promise<void> {
    const now = Date.now();
    const last = key.lastUsedAt?.getTime() ?? 0;
    if (now - last < LAST_USED_EVERY) return;
    await this.db.db.update(accessKeys).set({ lastUsedAt: new Date(now) }).where(eq(accessKeys.id, key.id));
    // On the key's first use of a day, so that the log can't grow for ever
    if (Math.floor(now / DAY) !== Math.floor(last / DAY)) {
      await this.db.db.delete(accessLog).where(and(eq(accessLog.userId, key.userId), lt(accessLog.createdAt, new Date(now - LOG_DAYS * DAY))));
    }
  }

  private async assertOwned(table: typeof schemas | typeof dbConnections, userId: string, ids: string[], message: string): Promise<void> {
    if (ids.length === 0) return;
    const [{ found }] = await this.db.db
      .select({ found: sql<number>`COUNT(*)::int` })
      .from(table)
      .where(and(inArray(table.id, ids), eq(table.userId, userId)));
    if (found !== ids.length) throw new NotFoundException(message);
  }
}
