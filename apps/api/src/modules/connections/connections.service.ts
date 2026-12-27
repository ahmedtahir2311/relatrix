import { createHash } from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DrizzleService } from '../../database/drizzle.service';
import { dbConnections, type DbConnection } from '../../database/schema';
import { CryptoService } from '../../common/security/crypto.service';
import { DbDriverFactory } from '../../integrations/target-db/db-driver.factory';
import type { IDbDriver } from '../../integrations/target-db/db-driver.interface';
import { readSnapshot, type DbSnapshot } from '../../integrations/target-db/db-snapshot';
import { Paginated } from '../../common/paginated';
import {
  type CreateConnectionDto,
  type ProbeConnectionDto,
  type UpdateConnectionDto,
} from '@relatrix/contracts';

/** A user's connection, for the modules that work on its database. */
export interface SavedConnection {
  row: DbConnection;
  /** The same for every connection to one database, and new when it points elsewhere. */
  databaseKey: string;
}

// Never expose passwordEncrypted to the API consumer
const SAFE_COLUMNS = {
  id: dbConnections.id,
  userId: dbConnections.userId,
  name: dbConnections.name,
  dialect: dbConnections.dialect,
  host: dbConnections.host,
  port: dbConnections.port,
  database: dbConnections.database,
  username: dbConnections.username,
  ssl: dbConnections.ssl,
  sslAllowSelfSigned: dbConnections.sslAllowSelfSigned,
  status: dbConnections.status,
  lastTestedAt: dbConnections.lastTestedAt,
  lastError: dbConnections.lastError,
  createdAt: dbConnections.createdAt,
  updatedAt: dbConnections.updatedAt,
} as const;

@Injectable()
export class ConnectionsService {
  private readonly logger = new Logger(ConnectionsService.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly crypto: CryptoService,
    private readonly factory: DbDriverFactory,
  ) {}

  async list(userId: string) {
    const [rows, [{ total }]] = await Promise.all([
      this.db.db
        .select(SAFE_COLUMNS)
        .from(dbConnections)
        .where(eq(dbConnections.userId, userId))
        .orderBy(asc(dbConnections.createdAt)),
      this.db.db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(dbConnections)
        .where(eq(dbConnections.userId, userId)),
    ]);

    return new Paginated(rows, { total, offset: 0, limit: total });
  }

  async create(userId: string, dto: CreateConnectionDto) {
    const passwordEncrypted = this.crypto.encrypt(dto.password);
    const [row] = await this.db.db
      .insert(dbConnections)
      .values({
        userId,
        name: dto.name,
        dialect: dto.dialect,
        host: dto.host,
        port: dto.port,
        database: dto.database,
        username: dto.username,
        passwordEncrypted,
        ssl: dto.ssl,
        sslAllowSelfSigned: dto.sslAllowSelfSigned,
      })
      .returning(SAFE_COLUMNS);
    return row;
  }

  async update(id: string, userId: string, dto: UpdateConnectionDto) {
    await this.assertOwnership(id, userId);

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.host !== undefined) patch.host = dto.host;
    if (dto.port !== undefined) patch.port = dto.port;
    if (dto.database !== undefined) patch.database = dto.database;
    if (dto.username !== undefined) patch.username = dto.username;
    if (dto.password !== undefined) patch.passwordEncrypted = this.crypto.encrypt(dto.password);
    if (dto.ssl !== undefined) patch.ssl = dto.ssl;
    if (dto.sslAllowSelfSigned !== undefined) patch.sslAllowSelfSigned = dto.sslAllowSelfSigned;

    // Any credential change resets status to untested
    const credentialChanged =
      dto.host || dto.port || dto.database || dto.username || dto.password || dto.ssl !== undefined || dto.sslAllowSelfSigned !== undefined;
    if (credentialChanged) {
      patch.status = 'untested';
      patch.lastTestedAt = null;
      patch.lastError = null;
    }

    const [row] = await this.db.db
      .update(dbConnections)
      .set(patch)
      .where(and(eq(dbConnections.id, id), eq(dbConnections.userId, userId)))
      .returning(SAFE_COLUMNS);
    return row;
  }

  async delete(id: string, userId: string): Promise<{ id: string }> {
    await this.assertOwnership(id, userId);
    await this.db.db
      .delete(dbConnections)
      .where(and(eq(dbConnections.id, id), eq(dbConnections.userId, userId)));
    return { id };
  }

  async probe(dto: ProbeConnectionDto) {
    const driver = await this.factory.createFromConfig(dto.dialect, {
      host: dto.host,
      port: dto.port,
      database: dto.database,
      username: dto.username,
      password: dto.password,
      ssl: dto.ssl,
      sslAllowSelfSigned: dto.sslAllowSelfSigned,
    });

    try {
      return await driver.testConnection();
    } finally {
      await driver.disconnect().catch(() => undefined);
    }
  }

  async test(id: string, userId: string) {
    const full = await this.assertOwnership(id, userId);
    const driver = await this.factory.createFromConnection(full);

    let result: Awaited<ReturnType<typeof driver.testConnection>>;
    try {
      result = await driver.testConnection();
    } finally {
      await driver.disconnect().catch(() => undefined);
    }

    // Persist the outcome
    await this.db.db
      .update(dbConnections)
      .set({
        status: result.ok ? 'ok' : 'failed',
        lastTestedAt: new Date(),
        lastError: result.ok ? null : (result.error ?? null),
        updatedAt: new Date(),
      })
      .where(eq(dbConnections.id, id));

    return result;
  }

  async executeQuery(id: string, userId: string, sql: string) {
    const full = await this.assertOwnership(id, userId);
    const driver = await this.factory.createFromConnection(full);
    try {
      const result = await driver.executeQuery(sql);
      await this.markReached(full);
      return result;
    } catch (err) {
      // The user's own SQL or database refused it: say why
      const { message, code } = err as { message?: string; code?: string };
      throw new BadRequestException(message || code || 'The query failed');
    } finally {
      await driver.disconnect().catch(() => undefined);
    }
  }

  /** Another user's connection is as good as none here. */
  async find(id: string, userId: string): Promise<SavedConnection> {
    const [row] = await this.db.db
      .select()
      .from(dbConnections)
      .where(and(eq(dbConnections.id, id), eq(dbConnections.userId, userId)))
      .limit(1);
    if (!row) throw new NotFoundException('Connection not found');
    const databaseKey = createHash('sha256')
      .update(JSON.stringify([row.dialect, row.host.toLowerCase(), row.port, row.database]))
      .digest('hex');
    return { row, databaseKey };
  }

  /** Opens the database for some work, and closes it again. */
  async use<T>({ row }: SavedConnection, work: (driver: IDbDriver) => Promise<T>): Promise<T> {
    const driver = await this.factory.createFromConnection(row);
    try {
      const result = await work(driver);
      await this.markReached(row);
      return result;
    } finally {
      await driver.disconnect().catch(() => undefined);
    }
  }

  /** Work that went through is as good as a test. Leaves a connection alone that changed meanwhile. */
  private async markReached(row: DbConnection): Promise<void> {
    if (row.status === 'ok') return;
    await this.db.db
      .update(dbConnections)
      .set({ status: 'ok', lastTestedAt: new Date(), lastError: null })
      .where(and(
        eq(dbConnections.id, row.id),
        // A Date holds milliseconds, the column microseconds
        sql`date_trunc('milliseconds', ${dbConnections.updatedAt}) = ${row.updatedAt.toISOString()}::timestamptz`,
      ));
  }

  /** The tables in the connection's database. */
  async readTables(connection: SavedConnection): Promise<DbSnapshot> {
    return this.use(connection, async (driver) => {
      try {
        return await readSnapshot(driver, connection.row.dialect);
      } catch (err) {
        const { message, code } = err as { message?: string; code?: string };
        throw new BadRequestException(`Could not read the database: ${message || code || 'no reason given'}`);
      }
    });
  }

  /** Runs a script Relatrix wrote. */
  async run(connection: SavedConnection, script: string): Promise<void> {
    await this.use(connection, (driver) => driver.executeSql(script));
  }

  async revealCredentials(id: string, userId: string) {
    const full = await this.assertOwnership(id, userId);
    // Audit trail for a sensitive action: returning a decrypted plaintext
    // password to the client. Kept even at default log levels so credential
    // access is visible without needing to reproduce or debug anything.
    this.logger.warn(`Credentials revealed for connection ${id} by user ${userId}`);
    return { password: this.crypto.decrypt(full.passwordEncrypted) };
  }

  private async assertOwnership(id: string, userId: string) {
    const [conn] = await this.db.db
      .select()
      .from(dbConnections)
      .where(eq(dbConnections.id, id))
      .limit(1);

    if (!conn) throw new NotFoundException('Connection not found');
    if (conn.userId !== userId) throw new ForbiddenException('Access denied');
    return conn;
  }
}
