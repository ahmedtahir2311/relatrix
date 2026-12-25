import { isIP } from 'net';
import { Pool } from 'pg';
import { ExpectedError } from '../../common/error-tracking';
import { explainCertificateError } from './certificate-error';
import type { IDbDriver, DriverConfig, TestConnectionResult, QueryResult } from './db-driver.interface';

export class PostgresDriver implements IDbDriver {
  private pool: Pool;

  constructor(config: DriverConfig) {
    this.pool = new Pool({
      // Dial the address the SSRF guard checked; resolving config.host again
      // could give a different answer
      host: config.address,
      port: config.port,
      database: config.database,
      user: config.username,
      password: config.password,
      // servername keeps SNI on the user's host name, which hosted providers
      // use to route the connection (pg only sets it itself for names)
      ssl: config.ssl
        ? {
            rejectUnauthorized: !config.sslAllowSelfSigned,
            // The name the certificate must be for
            host: config.host,
            ...(isIP(config.host) ? {} : { servername: config.host }),
          }
        : false,
      connectionTimeoutMillis: 5_000,
      max: 1,
    });
  }

  async testConnection(): Promise<TestConnectionResult> {
    const start = Date.now();
    try {
      const result = await this.pool.query<{ version: string }>('SELECT version()');
      const raw = result.rows[0]?.version ?? '';
      // Extract "PostgreSQL 16.2 ..." → "PostgreSQL 16.2"
      const serverVersion = raw.split(',')[0].trim();
      return { ok: true, latencyMs: Date.now() - start, serverVersion };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - start, error: explainCertificateError(err).message };
    }
  }

  async executeQuery(sql: string): Promise<QueryResult> {
    const client = await this.client();
    const start = Date.now();
    try {
      const result = await client.query({ text: sql, rowMode: 'array' });
      // pg returns an array of results for multi-statement; take the last one
      const last = Array.isArray(result) ? result[result.length - 1] : result;
      const fields = (last.fields ?? []).map((f: { name: string }) => ({ name: f.name }));
      const rows = (last.rows ?? []).map((row: unknown[]) =>
        Object.fromEntries(fields.map((f: { name: string }, i: number) => [f.name, row[i]])),
      );
      return {
        rows,
        fields,
        rowCount: last.rowCount ?? rows.length,
        command: last.command ?? 'OK',
        executionTimeMs: Date.now() - start,
      };
    } finally {
      client.release();
    }
  }

  async executeSql(sql: string): Promise<void> {
    try {
      const client = await this.client();
      try {
        await client.query(sql);
      } finally {
        client.release();
      }
    } catch (err) {
      throw new ExpectedError((err as Error).message);
    }
  }

  private async client() {
    return this.pool.connect().catch((err: unknown) => {
      throw explainCertificateError(err);
    });
  }

  async disconnect(): Promise<void> {
    await this.pool.end();
  }
}
