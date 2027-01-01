import { toDbConnection } from './connections/connection.presenter';
import { toGenerationJob } from './generation/generation.presenter';
import { toMigrationJob } from './migration/migration.presenter';
import { toSchema, toSchemaSummary } from './schemas/schema.presenter';
import { toUser } from './users';

// Presenters are the last thing between a database row and the client. Each
// case passes a row with every column plus secrets, and checks what is left.
const at = new Date(0);
const iso = '1970-01-01T00:00:00.000Z';
const dates = { createdAt: at, updatedAt: at };
const as = (row: object) => row as never;

describe('presenters', () => {
  it('toUser drops the password hash and token version', () => {
    const shown = { id: 'u', email: 'e', name: 'n', avatarUrl: null, pendingEmail: 'new' };
    expect(toUser(as({ ...shown, ...dates, emailVerifiedAt: at, passwordHash: 'x', tokenVersion: 1 }))).toEqual({ ...shown, mustConfirmEmail: false, createdAt: iso, updatedAt: iso });
  });

  it('toDbConnection drops the owner and the encrypted password', () => {
    const shown = {
      id: 'c', name: 'n', dialect: 'mysql', host: 'h', port: 1, database: 'd', username: 'u', ssl: true, sslAllowSelfSigned: true, status: 'ok', lastError: null,
    };
    const row = { ...shown, ...dates, lastTestedAt: null, userId: 'u', passwordEncrypted: 'x' };
    expect(toDbConnection(as(row))).toEqual({ ...shown, lastTestedAt: null, createdAt: iso, updatedAt: iso });
    expect(toDbConnection(as({ ...row, lastTestedAt: at })).lastTestedAt).toBe(iso);
  });

  it('toGenerationJob drops the owner and the file content', () => {
    const info = { format: 'SQL', fileName: 'f', fileSizeBytes: 1, downloadUrl: '/d' };
    const row = {
      id: 'j', userId: 'u', schemaId: null, schemaName: 's', status: 'completed', config: {}, estimate: null, rowsGenerated: 1,
      rowsEstimated: 1, errorInfo: null, createdAt: at, startedAt: at, completedAt: null,
      exportInfo: { ...info, sql: 'x', json: {}, csv: {} },
    };
    const job = toGenerationJob(as(row));
    expect(job).not.toHaveProperty('userId');
    expect(job.exportInfo).toEqual(info);
    expect(job).toMatchObject({ createdAt: iso, startedAt: iso, completedAt: null });
    expect(toGenerationJob(as({ ...row, exportInfo: null })).exportInfo).toBeNull();
    const directSeed = { connectionId: 'c', tablesSeeded: [], rowsInserted: 0 };
    expect(toGenerationJob(as({ ...row, exportInfo: { ...info, directSeed } })).exportInfo).toEqual({ ...info, directSeed });
  });

  it('toMigrationJob drops the owner and the SQL', () => {
    const info = { downloadUrl: '/d', fileName: 'f', fileSizeBytes: 1, dialect: 'mysql', tablesApplied: ['t'] };
    const row = {
      id: 'j', userId: 'u', schemaId: 's', schemaName: 's', status: 'completed', config: {}, tablesApplied: 1, errorInfo: null,
      createdAt: at, completedAt: at, exportInfo: { ...info, sql: 'x' },
    };
    const job = toMigrationJob(as(row));
    expect(job).not.toHaveProperty('userId');
    expect(job.exportInfo).toEqual(info);
    expect(toMigrationJob(as({ ...row, exportInfo: null })).exportInfo).toBeNull();
  });

  it('toSchema keeps the tree and drops internal columns', () => {
    const column = {
      id: 'c', tableId: 't', name: 'id', dataType: 'UUID', isPrimaryKey: true, isNullable: false, isUnique: false,
      isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0,
    };
    const table = { id: 't', schemaId: 's', name: 't', displayName: 'T', color: '#ffffff', positionX: 1, positionY: 2 };
    const rel = {
      id: 'r', schemaId: 's', sourceTableId: 't', sourceColumnId: 'c', targetTableId: 't', targetColumnId: 'c',
      relationshipType: 'ONE_TO_ONE', minCardinality: 1, maxCardinality: 1, onDelete: 'CASCADE',
    };
    const schema = { id: 's', name: 'n', description: null, version: 2 };
    expect(
      toSchema(as({
        ...schema, ...dates, userId: 'u',
        tables: [{ ...table, ...dates, columns: [{ ...column, ...dates }] }],
        relationships: [{ ...rel, ...dates }],
      })),
    ).toEqual({ ...schema, createdAt: iso, updatedAt: iso, tables: [{ ...table, columns: [column] }], relationships: [rel] });
    const counts = { tableCount: 1, relationshipCount: 1 };
    expect(toSchemaSummary(as({ ...schema, ...dates, ...counts, userId: 'u' }))).toEqual({
      ...schema, ...counts, createdAt: iso, updatedAt: iso,
    });
  });
});
