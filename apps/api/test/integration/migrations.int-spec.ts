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
