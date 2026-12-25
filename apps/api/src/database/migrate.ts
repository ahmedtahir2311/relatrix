import { join } from 'path';
import * as dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

/**
 * Applies the migrations without drizzle-kit, which production images leave
 * out: `node dist/database/migrate`. Run it before starting a new version.
 */
export async function runMigrations(connectionString: string): Promise<void> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await migrate(drizzle(client), { migrationsFolder: join(__dirname, 'migrations') });
  } finally {
    await client.end();
  }
}

/** What to do about the usual failures. Never shows the password. */
export function explainMigrationError(error: unknown, connectionString: string): string {
  // Drizzle wraps the database's own error, which says what went wrong
  const { cause } = error as { cause?: unknown };
  const { code, message } = (cause ?? error) as { code?: string; message?: string };
  const { username, host, pathname } = new URL(connectionString);
  const database = pathname.slice(1);
  switch (code) {
    case '28P01':
      return `${host} refused the password for user "${username}". Check DATABASE_URL in apps/api/.env.`;
    case '3D000':
      return `There is no database "${database}" on ${host}. Check DATABASE_URL in apps/api/.env.`;
    case 'ECONNREFUSED':
      return `Nothing answers at ${host}. Start the database with: pnpm services:up`;
    default:
      return message || String(error);
  }
}

if (require.main === module) {
  dotenv.config({ quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  runMigrations(url).then(
    () => console.log('Migrations applied'),
    (err: unknown) => {
      console.error(`Migrations failed: ${explainMigrationError(err, url)}`);
      process.exit(1);
    },
  );
}
