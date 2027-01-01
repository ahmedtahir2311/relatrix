/**
 * Seed script: a demo account with the same designs as the web app's demo
 * (apps/web/src/mocks/fixtures.ts).
 *
 * Run:  npm run db:seed
 */
import 'reflect-metadata';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';
import { SCHEMA_TEMPLATES, buildTemplate, replaceSchemaSchema, type SchemaTemplate } from '@relatrix/contracts';
import * as schema from './schema';
import { env } from '../config/env';
import { CryptoService } from '../common/security/crypto.service';

async function seed() {
  if (env.NODE_ENV !== 'development') {
    throw new Error(`It deletes every account and adds one with a public password, so it only runs where NODE_ENV is development, not ${env.NODE_ENV}.`);
  }
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  console.log('🌱  Seeding database…\n');

  // ── Wipe existing data (order matters — FK constraints) ────────────────────
  await db.delete(schema.migrationJobs);
  await db.delete(schema.generationJobs);
  await db.delete(schema.dbConnections);
  await db.delete(schema.relationships);
  await db.delete(schema.columns);
  await db.delete(schema.tables);
  await db.delete(schema.schemas);
  await db.delete(schema.passwordResetTokens);
  await db.delete(schema.users);
  console.log('  ✓ Cleared existing data');

  // ── Demo user ──────────────────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('demo1234', 12);
  const [user] = await db
    .insert(schema.users)
    .values({ email: 'demo@relatrix.dev', name: 'Demo User', passwordHash, emailVerifiedAt: new Date() })
    .returning();
  console.log(`  ✓ User created → ${user.email}`);

  // ── The ready-made designs ─────────────────────────────────────────────────
  for (const template of Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[]) {
    const { schemaName: name, description } = SCHEMA_TEMPLATES[template];
    const design = replaceSchemaSchema.parse({ name, description, ...buildTemplate(template) });
    const [{ id: schemaId }] = await db.insert(schema.schemas).values({ userId: user.id, name, description }).returning();
    await db.insert(schema.tables).values(design.tables.map(({ columns: _, ...table }) => ({ ...table, schemaId })));
    await db.insert(schema.columns).values(design.tables.flatMap((t) => t.columns.map((c) => ({ ...c, tableId: t.id }))));
    await db.insert(schema.relationships).values(design.relationships.map((r) => ({ ...r, schemaId })));
    console.log(`  ✓ ${name} → ${design.tables.length} tables, ${design.relationships.length} relationships`);
  }

  // ── Demo DB connections ────────────────────────────────────────────────────
  // Encrypted with the real CryptoService (not a bare base64 placeholder) so
  // revealCredentials/test/DIRECT_SEED work against these seeded rows too.
  const dummyEncrypted = new CryptoService().encrypt('demo-password-not-real');

  await db.insert(schema.dbConnections).values([
    {
      userId: user.id,
      name: 'Local Postgres',
      dialect: 'postgresql',
      host: 'localhost',
      port: 5432,
      database: 'myapp_dev',
      username: 'postgres',
      passwordEncrypted: dummyEncrypted,
      ssl: false,
      status: 'untested',
    },
    {
      userId: user.id,
      name: 'Staging Replica',
      dialect: 'postgresql',
      host: 'staging-db.internal',
      port: 5432,
      database: 'myapp_staging',
      username: 'readonly',
      passwordEncrypted: dummyEncrypted,
      ssl: true,
      sslAllowSelfSigned: true,
      status: 'failed',
      lastError: 'Connection refused: host unreachable',
    },
  ]);

  console.log('  ✓ DB connections created');

  console.log('\n✅  Seed complete!');
  console.log('   Login → demo@relatrix.dev / demo1234\n');

  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
