import { readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';

const migration = readFileSync(join(__dirname, '../../src/database/migrations/0002_lowercase_emails.sql'), 'utf8');

describe('0002_lowercase_emails', () => {
  it('lowercases emails, except where two accounts would then share one', async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      // Rolled back, so the other tests never see these
      await client.query('BEGIN');
      const emails = ['Ada@Mig.test', 'bob@mig.test', 'Cy@mig.test', 'cy@mig.test'];
      for (const email of emails) {
        await client.query("INSERT INTO users (email, name, password_hash) VALUES ($1, 'x', 'x')", [email]);
      }
      await client.query(migration);
      const { rows } = await client.query("SELECT email FROM users WHERE email ILIKE '%@mig.test' ORDER BY email COLLATE \"C\"");
      expect(rows.map((r) => r.email)).toEqual(['Cy@mig.test', 'ada@mig.test', 'bob@mig.test', 'cy@mig.test']);
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  });
});

describe('0003_ssl_allow_self_signed', () => {
  it('keeps accepting any certificate for saved PostgreSQL connections, and only those', async () => {
    const [, update] = readFileSync(join(__dirname, '../../src/database/migrations/0003_ssl_allow_self_signed.sql'), 'utf8').split('--> statement-breakpoint');
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      const { rows: [user] } = await client.query("INSERT INTO users (email, name, password_hash) VALUES ('ssl@mig.test', 'x', 'x') RETURNING id");
      for (const [name, dialect, ssl] of [['a', 'postgresql', true], ['b', 'postgresql', false], ['c', 'mysql', true]]) {
        await client.query(
          "INSERT INTO db_connections (user_id, name, dialect, host, database, username, password_encrypted, ssl) VALUES ($1, $2, $3, 'h', 'd', 'u', 'x', $4)",
          [user.id, name, dialect, ssl],
        );
      }
      await client.query(update);
      const { rows } = await client.query('SELECT name FROM db_connections WHERE user_id = $1 AND ssl_allow_self_signed', [user.id]);
      expect(rows).toEqual([{ name: 'a' }]);
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  });
});

describe('0010_confirm_email', () => {
  it('counts the accounts that were there as confirmed', async () => {
    const update = readFileSync(join(__dirname, '../../src/database/migrations/0010_confirm_email.sql'), 'utf8').split('--> statement-breakpoint').at(-1)!;
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query("INSERT INTO users (email, name, password_hash) VALUES ('old@mig.test', 'x', 'x')");
      await client.query(update);
      const { rows } = await client.query("SELECT email_verified_at IS NOT NULL AS confirmed FROM users WHERE email = 'old@mig.test'");
      expect(rows).toEqual([{ confirmed: true }]);
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  });
});
