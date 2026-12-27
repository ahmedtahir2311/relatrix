import { randomBytes } from 'crypto';
import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Client, type QueryResultRow } from 'pg';
import { env } from '../../config/env';
import { ExpectedError } from '../../common/error-tracking';
import { clientConfig, parseServer, type SandboxServer } from './sandbox-server';

const PREFIX = 'rlx_';
/** A database that is older than this was left behind by a crash. */
const STALE_MS = 2 * 60 * 60_000;
/** A server that stops answering must not hold up the runs behind it. */
const ADMIN_QUERY_MS = 60_000;
const GOODBYE_MS = 5_000;

async function close(client: Client): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const giveUp = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      (client as unknown as { connection: { stream: { destroy(): void } } }).connection.stream.destroy();
      resolve();
    }, GOODBYE_MS);
  });
  await Promise.race([client.end().catch(() => undefined), giveUp]);
  clearTimeout(timer);
}

/**
 * A throwaway database, reached as `owner` or `app`, which can reach nothing
 * else on the server. There is no way in as superuser, on purpose: a design's
 * defaults and a user's policies are SQL, and a trigger hidden in them would
 * run with the rights of whoever touches the table next.
 */
export class Sandbox {
  private readonly clients: Client[] = [];

  constructor(
    private readonly server: SandboxServer,
    readonly name: string,
    private readonly password: string,
  ) {}

  /** The role that owns the tables. It may switch triggers off, to fill them faster. */
  owner(): Promise<Client> {
    return this.connect(`${this.name}_owner`);
  }

  /** A role that owns nothing, as an app should have. Row-level security applies to it. */
  app(): Promise<Client> {
    return this.connect(`${this.name}_app`);
  }

  get appRole(): string {
    return `${this.name}_app`;
  }

  async disconnect(): Promise<void> {
    await Promise.all(this.clients.splice(0).map(close));
  }

  private connect(user: string): Promise<Client> {
    return this.open(new Client(clientConfig(this.server, { database: this.name, user, password: this.password })));
  }

  private async open(client: Client): Promise<Client> {
    // The database is dropped under it when a run takes too long. The query
    // that was running fails by itself; without a listener this would end the process.
    client.on('error', () => undefined);
    await client.connect();
    this.clients.push(client);
    return client;
  }
}

/** Throwaway PostgreSQL databases on a server of their own (SANDBOX_DATABASE_URL, or the user's). Needs version 15 or later. */
@Injectable()
export class SandboxService {
  private readonly logger = new Logger(SandboxService.name);
  private prepared?: Promise<void>;

  get isAvailable(): boolean {
    return env.SANDBOX_DATABASE_URL !== undefined;
  }

  /**
   * Makes a database, hands it to `work`, and drops it whatever happens. On
   * `own`, a server that the user connected, or else on this server's.
   */
  async use<T>(limitMs: number, work: (sandbox: Sandbox) => Promise<T>, own?: SandboxServer): Promise<T> {
    const server = own ?? this.shared();
    if (own) await this.prepare(own);
    else {
      await (this.prepared ??= this.prepare(server).catch((err) => {
        this.prepared = undefined;
        throw err;
      }));
    }
    const name = `${PREFIX}${randomBytes(6).toString('hex')}`;
    const password = randomBytes(24).toString('hex');
    const sandbox = new Sandbox(server, name, password);
    let timer: NodeJS.Timeout | undefined;
    try {
      await this.create(server, name, password);
      const outOfTime = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new ExpectedError(`This took longer than ${Math.round(limitMs / 60_000)} minutes and was stopped. Try fewer rows.`));
        }, limitMs);
      });
      return await Promise.race([work(sandbox), outOfTime]);
    } finally {
      clearTimeout(timer);
      // Ends whatever still runs in it
      await this.drop(server, name).catch((err: Error) => this.logger.warn(`Could not drop ${name}: ${err.message}`));
      await sandbox.disconnect();
    }
  }

  /**
   * Whether throwaway databases can be made on a server that a user wants to
   * connect, in words for them. It must be empty: `prepare` changes who may
   * connect to it, and users' SQL runs there.
   */
  async inspect(server: SandboxServer): Promise<{ systemId: string }> {
    let found;
    try {
      found = await this.asAdmin(server, async (run) => {
        const { rows } = await run<{ version: number; name: string; superuser: boolean; others: string[]; systemId: string }>(`
          SELECT current_setting('server_version_num')::int AS version, current_setting('server_version') AS name,
            (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser,
            ARRAY(SELECT datname::text FROM pg_database WHERE datname NOT IN ('postgres', 'template0', 'template1') AND datname !~ '^${PREFIX}[0-9a-f]{12}$' ORDER BY 1) AS others,
            (SELECT system_identifier::text FROM pg_control_system()) AS "systemId"`);
        return rows[0];
      });
    } catch (err) {
      throw new BadRequestException(`Could not connect: ${(err as Error).message || 'the server did not answer'}`);
    }
    if (found.version < 150_000) throw new BadRequestException(`This is PostgreSQL ${found.name}. Tests need version 15 or later.`);
    if (!found.superuser) throw new BadRequestException(`"${server.username}" is not a superuser, which making test databases needs. Most hosted databases don't allow it; one you run yourself does.`);
    if (found.others.length > 0) {
      throw new BadRequestException(`This server already holds other databases (${found.others.slice(0, 3).join(', ')}). Use an empty one, so that tests can't touch real data.`);
    }
    return { systemId: found.systemId };
  }

  private shared(): SandboxServer {
    if (!env.SANDBOX_DATABASE_URL) throw new ServiceUnavailableException('This needs a test database. Connect one under Integrations.');
    return parseServer(env.SANDBOX_DATABASE_URL);
  }

  private async create(server: SandboxServer, name: string, password: string): Promise<void> {
    await this.asAdmin(server, async (run) => {
      // The names and the password are made above, of letters and digits only
      for (const role of ['owner', 'app']) {
        await run(`CREATE ROLE ${name}_${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS CONNECTION LIMIT 20`);
        await run(`ALTER ROLE ${name}_${role} SET temp_file_limit = '2GB'`);
        await run(`ALTER ROLE ${name}_${role} SET statement_timeout = '120s'`);
      }
      await run(`GRANT SET ON PARAMETER session_replication_role TO ${name}_owner`);
      // Policies in the style of Supabase are for this role
      await run(`GRANT authenticated TO ${name}_app`);
      await run(`CREATE DATABASE ${name} OWNER ${name}_owner`);
      await run(`COMMENT ON DATABASE ${name} IS '${new Date().toISOString()}'`);
      await run(`REVOKE ALL ON DATABASE ${name} FROM PUBLIC`);
      await run(`GRANT CONNECT ON DATABASE ${name} TO ${name}_app`);
    });
  }

  private async drop(server: SandboxServer, name: string): Promise<void> {
    await this.asAdmin(server, async (run) => {
      await run(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      for (const role of ['owner', 'app']) {
        const { rows } = await run(`SELECT 1 FROM pg_roles WHERE rolname = '${name}_${role}'`);
        // Takes back what it was granted, which would keep it from being dropped
        if (rows.length > 0) await run(`DROP OWNED BY ${name}_${role}; DROP ROLE ${name}_${role}`);
      }
    });
  }

  /** Once for each process: closes the server's own databases, and clears up after crashes. */
  private async prepare(server: SandboxServer): Promise<void> {
    await this.asAdmin(server, async (run) => {
      for (const db of ['postgres', 'template1']) await run(`REVOKE CONNECT, TEMPORARY ON DATABASE ${db} FROM PUBLIC`);
      for (const role of ['anon', 'authenticated']) {
        await run(`DO $$ BEGIN CREATE ROLE ${role} NOLOGIN; EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END $$`);
      }
      const { rows } = await run<{ datname: string; made: string | null }>(
        `SELECT datname, shobj_description(oid, 'pg_database') AS made FROM pg_database WHERE datname ~ '^${PREFIX}[0-9a-f]{12}$'`,
      );
      for (const { datname, made } of rows) {
        if (!made || Date.now() - Date.parse(made) < STALE_MS) continue;
        await this.drop(server, datname);
        this.logger.log(`Dropped ${datname}, left behind by an earlier run`);
      }
    });
  }

  private async asAdmin<T>(server: SandboxServer, work: (run: <R extends QueryResultRow>(sql: string) => Promise<{ rows: R[] }>) => Promise<T>): Promise<T> {
    const client = new Client({ ...clientConfig(server, { user: server.username, password: server.password, database: server.database }), query_timeout: ADMIN_QUERY_MS });
    client.on('error', () => undefined);
    await client.connect();
    try {
      return await work((sql) => client.query(sql));
    } finally {
      await close(client);
    }
  }
}
