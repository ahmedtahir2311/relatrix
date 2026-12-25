import { describe, expect, it } from 'vitest';
import {
  canReference,
  createConnectionSchema,
  createTableSchema,
  createMigrationJobSchema,
  jobSubscriptionSchema,
  paginationQuerySchema,
  signUpSchema,
  startGenerationSchema,
  updateConnectionSchema,
  updateProfileSchema,
  updateSchemaSchema,
} from './index';

const uuid = '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f';

describe('auth', () => {
  it('rejects short passwords with the message the forms show', () => {
    const r = signUpSchema.safeParse({ email: 'a@b.co', name: 'Al', password: 'short' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('Password must be at least 8 characters');
  });

  it('requires at least one profile field', () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfileSchema.safeParse({ name: 'Ada' }).success).toBe(true);
  });
});

describe('connections', () => {
  it('fills in defaults and coerces the port', () => {
    const r = createConnectionSchema.parse({
      name: 'local',
      host: 'db.example.com',
      port: '6543',
      database: 'app',
      username: 'app',
      password: 'secret',
    });
    expect(r).toMatchObject({ dialect: 'postgresql', port: 6543, ssl: false, sslAllowSelfSigned: false });
  });

  it('cannot change the dialect of a saved connection', () => {
    const r = updateConnectionSchema.parse({ dialect: 'mysql', name: 'x' });
    expect(r).toEqual({ name: 'x' });
  });
});

describe('schemas', () => {
  it('rejects an empty update', () => {
    expect(updateSchemaSchema.safeParse({}).success).toBe(false);
  });
});

describe('generation', () => {
  it('needs a connection for DIRECT_SEED', () => {
    const r = startGenerationSchema.safeParse({ schemaId: uuid, exportFormat: 'DIRECT_SEED' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(['connectionId']);
  });
});

describe('migration', () => {
  it('needs a dialect for SQL_FILE', () => {
    const r = createMigrationJobSchema.safeParse({ format: 'SQL_FILE', schemaId: uuid });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({
      path: ['dialect'],
      message: 'dialect is required for SQL_FILE format',
    });
  });

  it('needs a connection for DIRECT_APPLY', () => {
    const r = createMigrationJobSchema.safeParse({ format: 'DIRECT_APPLY', schemaId: uuid });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(['connectionId']);
  });

  it('accepts a complete SQL_FILE request and defaults the mode', () => {
    const r = createMigrationJobSchema.parse({ format: 'SQL_FILE', schemaId: uuid, dialect: 'mysql' });
    expect(r).toEqual({ format: 'SQL_FILE', schemaId: uuid, dialect: 'mysql', mode: 'safe' });
  });
});

describe('pagination', () => {
  it('coerces query strings and caps the limit', () => {
    expect(paginationQuerySchema.parse({ offset: '5', limit: '10' })).toEqual({ offset: 5, limit: 10 });
    expect(paginationQuerySchema.safeParse({ limit: '1000' }).success).toBe(false);
  });
});

describe('realtime', () => {
  it('accepts only a job ID string as the subscribe body', () => {
    expect(jobSubscriptionSchema.safeParse(uuid).success).toBe(true);
    expect(jobSubscriptionSchema.safeParse({ jobId: uuid }).success).toBe(false);
    expect(jobSubscriptionSchema.safeParse("' OR 1=1 --").success).toBe(false);
  });
});

describe('security rules', () => {
  it('accepts only http(s) avatar URLs', () => {
    expect(updateProfileSchema.safeParse({ avatarUrl: 'https://cdn.example.com/a.png' }).success).toBe(true);
    for (const avatarUrl of ['javascript:alert(1)', 'data:text/html,<script>x</script>', 'ftp://x.example/a.png']) {
      expect(updateProfileSchema.safeParse({ avatarUrl }).success).toBe(false);
    }
    expect(updateProfileSchema.safeParse({ avatarUrl: null }).success).toBe(true);
  });

  it('keeps identifiers within the 63 bytes PostgreSQL stores', () => {
    expect(createTableSchema.safeParse({ name: 'a'.repeat(63) }).success).toBe(true);
    expect(createTableSchema.safeParse({ name: 'a'.repeat(64) }).success).toBe(false);
  });
});

describe('canReference', () => {
  it('lets an INTEGER point at a SERIAL key, but not the other way round', () => {
    expect(canReference('INTEGER', 'SERIAL')).toBe(true);
    expect(canReference('SERIAL', 'INTEGER')).toBe(false);
  });

  it('otherwise needs equal types', () => {
    expect(canReference('UUID', 'UUID')).toBe(true);
    expect(canReference('BIGINT', 'SERIAL')).toBe(false);
    expect(canReference('INTEGER', 'UUID')).toBe(false);
  });
});
