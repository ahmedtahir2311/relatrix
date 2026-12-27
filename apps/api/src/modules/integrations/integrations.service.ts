import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { DeletedIntegration, IntegrationKind, SaveAiIntegrationDto, SaveSandboxIntegrationDto } from '@relatrix/contracts';
import { CryptoService } from '../../common/security/crypto.service';
import { DrizzleService } from '../../database/drizzle.service';
import { integrations, type Integration } from '../../database/schema';
import type { AiKey } from '../../integrations/ai/ai-client.service';
import { AiKeyService } from '../../integrations/ai/ai-key.service';
import { resolveUserServer, type SandboxServer } from '../../integrations/sandbox/sandbox-server';
import { SandboxService } from '../../integrations/sandbox/sandbox.service';

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly db: DrizzleService,
    private readonly crypto: CryptoService,
    private readonly aiKeys: AiKeyService,
    private readonly sandbox: SandboxService,
  ) {}

  list(userId: string): Promise<Integration[]> {
    return this.db.db.select().from(integrations).where(eq(integrations.userId, userId));
  }

  /** Nothing is saved that doesn't work. */
  async saveAi(userId: string, { provider, apiKey }: SaveAiIntegrationDto): Promise<void> {
    await this.aiKeys.check(provider, apiKey);
    await this.save(userId, 'ai', { provider, keyEnd: apiKey.slice(-4) }, apiKey);
  }

  async saveSandbox(userId: string, { url }: SaveSandboxIntegrationDto): Promise<void> {
    const server = await resolveUserServer(url);
    const found = await this.sandbox.inspect(server);
    if (found.systemId === (await this.ownSystemId())) {
      throw new BadRequestException('This server holds Relatrix’s own data. Tests need a server of their own.');
    }
    await this.save(userId, 'sandbox', { host: server.host, port: server.port, username: server.username, ssl: server.ssl !== 'off' }, url);
  }

  async remove(userId: string, kind: IntegrationKind): Promise<DeletedIntegration> {
    const [gone] = await this.db.db.delete(integrations).where(this.one(userId, kind)).returning({ kind: integrations.kind });
    if (!gone) throw new NotFoundException('This is not connected');
    return gone;
  }

  async hasSandbox(userId: string): Promise<boolean> {
    return (await this.db.db.select({ kind: integrations.kind }).from(integrations).where(this.one(userId, 'sandbox'))).length > 0;
  }

  /** The user's own server for throwaway databases, its address checked again. */
  async sandboxServer(userId: string): Promise<SandboxServer | undefined> {
    const [row] = await this.db.db.select().from(integrations).where(this.one(userId, 'sandbox'));
    return row && resolveUserServer(this.crypto.decrypt(row.secretEncrypted));
  }

  /** The user's key for an AI service. It goes to that service and nowhere else. */
  async aiKey(userId: string): Promise<AiKey | undefined> {
    const [row] = await this.db.db.select().from(integrations).where(this.one(userId, 'ai'));
    return row && 'provider' in row.details ? { provider: row.details.provider, key: this.crypto.decrypt(row.secretEncrypted) } : undefined;
  }

  private one(userId: string, kind: IntegrationKind) {
    return and(eq(integrations.userId, userId), eq(integrations.kind, kind));
  }

  private async save(userId: string, kind: IntegrationKind, details: Integration['details'], secret: string): Promise<void> {
    const values = { details, secretEncrypted: this.crypto.encrypt(secret), savedAt: new Date() };
    await this.db.db
      .insert(integrations)
      .values({ userId, kind, ...values })
      .onConflictDoUpdate({ target: [integrations.userId, integrations.kind], set: values });
  }

  /** Tells servers apart whatever name they go by. */
  private async ownSystemId(): Promise<string> {
    const { rows } = await this.db.db.execute<{ id: string }>(sql`SELECT system_identifier::text AS id FROM pg_control_system()`);
    return rows[0].id;
  }
}
