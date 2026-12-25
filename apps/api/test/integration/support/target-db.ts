import { Client } from 'pg';

/** A second database, playing the part of the one a user connects to. */
export function targetDbUrl(): URL {
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname += '_target';
  return url;
}

/** The target database as a client of the API describes it. */
export function targetConnection() {
  const url = targetDbUrl();
  return {
    name: 'target',
    dialect: 'postgresql',
    // Any name does: the tests that connect replace the SSRF guard's lookup
    host: 'db.example.com',
    port: Number(url.port || 5432),
    database: url.pathname.slice(1),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: false,
  };
}

export async function queryTarget<T = Record<string, unknown>>(sql: string): Promise<T[]> {
  const client = new Client({ connectionString: targetDbUrl().href });
  await client.connect();
  try {
    return (await client.query(sql)).rows as T[];
  } finally {
    await client.end();
  }
}

export const resetTarget = () => queryTarget('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
