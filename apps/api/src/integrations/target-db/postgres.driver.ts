import { Pool } from 'pg';
import type { IDbDriver, DriverConfig, TestConnectionResult, QueryResult } from './db-driver.interface';

export class PostgresDriver implements IDbDriver {
  private pool: Pool;

  constructor(config: DriverConfig) {
    this.pool = new Pool({
      host: config.host,
      port: config.port,
      database: config.database,
      user: config.username,
      password: config.password,
      ssl: config.ssl ? { rejectUnauthorized: false } : false,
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
      return { ok: false, latencyMs: Date.now() - start, error: (err as Error).message };
    }
  }

  async executeQuery(sql: string): Promise<QueryResult> {
    const client = await this.pool.connect();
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
    const client = await this.pool.connect();
    try {
      await client.query(sql);
    } finally {
      client.release();
    }
  }

  async disconnect(): Promise<void> {
    await this.pool.end();
  }
}
