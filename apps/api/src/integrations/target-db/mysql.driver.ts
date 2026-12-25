import { connect } from 'net';
import { createConnection, type Connection, type RowDataPacket, type FieldPacket } from 'mysql2/promise';
import { ExpectedError } from '../../common/error-tracking';
import { explainCertificateError } from './certificate-error';
import type { IDbDriver, DriverConfig, TestConnectionResult, QueryResult } from './db-driver.interface';

export class MysqlDriver implements IDbDriver {
  private connection: Connection | null = null;

  constructor(private readonly config: DriverConfig) {}

  async testConnection(): Promise<TestConnectionResult> {
    const start = Date.now();
    try {
      const conn = await this.getConnection();
      const [rows] = await conn.query<RowDataPacket[]>('SELECT VERSION() AS version');
      return {
        ok: true,
        latencyMs: Date.now() - start,
        serverVersion: `MySQL ${rows[0]?.version ?? ''}`,
      };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, error: (err as Error).message };
    }
  }

  async executeQuery(sql: string): Promise<QueryResult> {
    const conn = await this.getConnection();
    const start = Date.now();
    const [rows, fieldPackets] = await conn.query<RowDataPacket[]>(sql);
    // undefined for a statement with no result set (INSERT, UPDATE, DDL)
    const fields = ((fieldPackets ?? []) as FieldPacket[]).map((f) => ({ name: f.name }));
    const resultRows = Array.isArray(rows)
      ? (rows as RowDataPacket[]).map((r) => r as Record<string, unknown>)
      : [];
    const affectedRows = !Array.isArray(rows) ? ((rows as { affectedRows?: number }).affectedRows ?? 0) : resultRows.length;
    return {
      rows: resultRows,
      fields,
      rowCount: affectedRows,
      command: 'OK',
      executionTimeMs: Date.now() - start,
    };
  }

  async executeSql(sql: string): Promise<void> {
    try {
      const conn = await this.getConnection();
      // multipleStatements (set on the connection below) lets the MySQL server
      // parse the whole script itself, so semicolons inside string/JSON
      // literals are handled correctly — a naive JS-side split on ";" cannot
      // do this safely. Generated INSERT scripts already wrap themselves in
      // BEGIN/COMMIT; DDL statements auto-commit individually in MySQL
      // regardless of transaction state, so no extra wrapper is added here.
      await conn.query(sql);
    } catch (err) {
      throw new ExpectedError((err as Error).message);
    }
  }

  async disconnect(): Promise<void> {
    await this.connection?.end();
    this.connection = null;
  }

  private async getConnection(): Promise<Connection> {
    if (!this.connection) {
      this.connection = await createConnection({
        // host stays the name, for TLS (SNI); the socket goes to the address
        // the SSRF guard checked, so the name is never resolved again
        host: this.config.host,
        port: this.config.port,
        stream: () => connect(this.config.port, this.config.address),
        database: this.config.database,
        user: this.config.username,
        password: this.config.password,
        ssl: this.config.ssl
          ? this.config.sslAllowSelfSigned
            ? { rejectUnauthorized: false }
            : { rejectUnauthorized: true, verifyIdentity: true }
          : undefined,
        connectTimeout: 5_000,
        multipleStatements: true,
      }).catch((err: Error) => {
        // Without TLS, MySQL's default login would have to trust whatever key
        // the network hands over, and could give the password away. mysql2
        // refuses; allowPublicKeyRetrieval must stay off.
        if (!this.config.ssl && /RSA public key/i.test(err.message)) {
          throw new Error('This MySQL server only accepts the password over an encrypted connection. Turn on SSL for this connection.');
        }
        throw explainCertificateError(err);
      });
    }
    return this.connection;
  }
}
