import './env';
import { join } from 'path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';
import { targetDbUrl } from './target-db';

/** Creates the test databases if they are missing, migrates and empties them. */
export default async function globalSetup(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  const database = url.pathname.slice(1);
  // Everything in it is about to be deleted
  if (!database.endsWith('_test')) {
    throw new Error(`Refusing to run: the test database must be named *_test, not "${database}"`);
  }

  const admin = new URL(url);
  admin.pathname = '/postgres';
  await withClient(admin.href, async (client) => {
    for (const name of [database, targetDbUrl().pathname.slice(1)]) {
      const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
      if (!rowCount) await client.query(`CREATE DATABASE "${name}"`);
    }
  }).catch((err: Error) => {
    throw new Error(`No test database at ${url.host} (${err.message}). Run pnpm services:up, or set TEST_DATABASE_URL.`);
  });

  await withClient(url.href, async (client) => {
    await migrate(drizzle(client), { migrationsFolder: join(__dirname, '../../../src/database/migrations') });
    await client.query('TRUNCATE users CASCADE');
  });
}

async function withClient(connectionString: string, fn: (client: Client) => Promise<void>): Promise<void> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await fn(client);
  } finally {
    await client.end();
  }
}
