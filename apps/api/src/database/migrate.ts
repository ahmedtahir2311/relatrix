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

if (require.main === module) {
  dotenv.config();
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  runMigrations(process.env.DATABASE_URL).then(
    () => console.log('Migrations applied'),
    (err: Error) => {
      console.error(`Migrations failed: ${err.message}`);
      process.exit(1);
    },
  );
}
