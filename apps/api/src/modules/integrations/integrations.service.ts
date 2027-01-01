import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { and, eq, sql } from 'drizzle-orm';
import type { DeletedIntegration, IntegrationKind, ReportCrashDto, SaveAiIntegrationDto, SaveEmailIntegrationDto, SaveErrorsIntegrationDto, SaveSandboxIntegrationDto } from '@relatrix/contracts';
import { onUserError, type UserError } from '../../common/error-tracking';
import { CryptoService } from '../../common/security/crypto.service';
import { DrizzleService } from '../../database/drizzle.service';
import { integrations, type Integration } from '../../database/schema';
import type { AiKey } from '../../integrations/ai/ai-client.service';
import { AiKeyService } from '../../integrations/ai/ai-key.service';
import { EmailService, type MailServer } from '../../integrations/email/email.service';
import { checkSentry, parseDsn, sendToSentry } from '../../integrations/errors/sentry-project';
import { resolveUserServer, type SandboxServer } from '../../integrations/sandbox/sandbox-server';
import { SandboxService } from '../../integrations/sandbox/sandbox.service';
import { resolveUserHost } from '../../integrations/target-db/server-address';
import { UsersService } from '../users';

@Injectable()
export class IntegrationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly crypto: CryptoService,
    private readonly aiKeys: AiKeyService,
    private readonly sandbox: SandboxService,
    private readonly email: EmailService,
    private readonly users: UsersService,
  ) {}

  onModuleInit(): void {
    onUserError((userId, error) => void this.reportError(userId, error));
  }

  onModuleDestroy(): void {
    onUserError(undefined);
  }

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

  /**
   * Reset links go through this server, so whoever sets it could take the
   * account over. A session alone is not enough for that.
   */
  async saveEmail(userId: string, { accountPassword, password, ...details }: SaveEmailIntegrationDto): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user || !(await bcrypt.compare(accountPassword, user.passwordHash))) throw new ForbiddenException('That is not your Relatrix password.');
    await this.email.sendTest(user.email, { ...details, password, address: await resolveUserHost(details.host) });
    await this.save(userId, 'email', details, password);
  }

  async saveErrors(userId: string, { dsn }: SaveErrorsIntegrationDto): Promise<void> {
    await checkSentry(dsn);
    const { host, projectId } = parseDsn(dsn);
    await this.save(userId, 'errors', { host, projectId }, dsn);
  }

  /** The user's own mail server, its address checked again. */
  async mailServer(userId: string): Promise<MailServer | undefined> {
    const [row] = await this.db.db.select().from(integrations).where(this.one(userId, 'email'));
    if (!row || !('from' in row.details)) return undefined;
    const { host, port, username, from } = row.details;
    return { host, port, username, from, address: await resolveUserHost(host), password: this.crypto.decrypt(row.secretEncrypted) };
  }

  reportCrash(userId: string, { name, message, stack, page }: ReportCrashDto): Promise<void> {
    return this.reportError(userId, { type: name, message, stack, where: page });
  }

  /** Does nothing for a user without error tracking, and never throws: an error must not cause the next. */
  private async reportError(userId: string, error: UserError): Promise<void> {
    try {
      const [row] = await this.db.db.select().from(integrations).where(this.one(userId, 'errors'));
      if (!row) return;
      const status = await sendToSentry(this.crypto.decrypt(row.secretEncrypted), error);
      if (status > 299) this.logger.warn(`A user's Sentry project answered ${status}`);
    } catch (err) {
      this.logger.warn(`Could not report to a user's Sentry project: ${(err as Error).message}`);
    }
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
