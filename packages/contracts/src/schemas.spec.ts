import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import {
  changePasswordSchema,
  createColumnSchema,
  createConnectionSchema,
  createMigrationJobSchema,
  createRelationshipSchema,
  createSchemaSchema,
  createTableSchema,
  DATA_TYPES,
  executeQuerySchema,
  forgotPasswordSchema,
  paginationQuerySchema,
  previewMigrationSchema,
  probeConnectionSchema,
  querySchemasSchema,
  refreshTokenSchema,
  replaceSchemaSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  startGenerationSchema,
  updateColumnSchema,
  updateConnectionSchema,
  updateRelationshipSchema,
  updateSchemaSchema,
  updateTableSchema,
} from './index';

const id = '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f';
const s = (length: number) => 'a'.repeat(length);
const target = { host: 'db.example.com', port: 5432, database: 'd', username: 'u', password: 'p' };
const ends = { sourceTableId: id, sourceColumnId: id, targetTableId: id, targetColumnId: id };
const replaceTable = { id, name: 't', displayName: 'T', columns: [] };

/** [schema name, schema, a valid request, field changes to accept, field changes to refuse] */
const RULES: Array<[string, ZodType, object, object[], object[]]> = [
  ['signUp', signUpSchema, { email: 'a@b.co', name: 'Al', password: s(8) },
    [{ name: s(100) }, { password: s(128) }],
    [{ email: 'a' }, { name: 'A' }, { name: s(101) }, { password: s(7) }, { password: s(129) }, { email: undefined }]],
  ['signIn', signInSchema, { email: 'a@b.co', password: 'x' }, [], [{ email: '' }, { password: '' }]],
  ['refreshToken', refreshTokenSchema, { refreshToken: 'x' }, [], [{ refreshToken: '' }]],
  ['forgotPassword', forgotPasswordSchema, { email: 'a@b.co' }, [], [{ email: 'a@' }]],
  ['resetPassword', resetPasswordSchema, { token: 't', newPassword: s(8) }, [], [{ token: '' }, { newPassword: s(7) }]],
  ['changePassword', changePasswordSchema, { currentPassword: 'x', newPassword: s(8) }, [], [{ currentPassword: '' }, { newPassword: s(7) }]],
  ['createConnection', createConnectionSchema, { name: 'n', ...target },
    [{ port: 1 }, { port: 65535 }, { port: undefined }, { dialect: 'mysql' }],
    [{ port: 0 }, { port: 65536 }, { port: 1.5 }, { port: 'x' }, { host: '' }, { host: s(254) }, { name: s(101) }, { dialect: 'sqlite' }, { ssl: 'yes' }, { sslAllowSelfSigned: 'yes' }]],
  ['probeConnection', probeConnectionSchema, target, [], [{ port: undefined }, { password: '' }]],
  ['updateConnection', updateConnectionSchema, {}, [{ name: 'n' }, { ssl: false }], [{ name: '' }, { password: '' }, { port: 0 }]],
  ['executeQuery', executeQuerySchema, { sql: 'x' }, [{ sql: s(100_000) }], [{ sql: '' }, { sql: s(100_001) }]],
  ['createSchema', createSchemaSchema, { name: 'n' },
    [{ name: '_x1' }, { description: null }, { description: s(500) }],
    [{ name: '' }, { name: '1a' }, { name: 'a-b' }, { name: 'é' }, { name: 'a\n' }, { description: s(501) }]],
  ['updateSchema', updateSchemaSchema, { name: 'n' }, [{ name: undefined, description: null }], [{ name: undefined }, { name: 'a b' }]],
  ['createTable', createTableSchema, { name: 't' }, [{ color: '#ABCDEF' }, { positionX: -1.5 }], [{ color: 'red' }, { color: '#fff' }, { displayName: '' }, { positionX: '1' }]],
  ['updateTable', updateTableSchema, {}, [{ name: 'x' }], [{ name: 'x"' }, { color: 'url(x)' }]],
  ['createColumn', createColumnSchema, { tableId: id, name: 'c' },
    [...DATA_TYPES.map((dataType) => ({ dataType })), { defaultValue: null }],
    [{ tableId: 'x' }, { dataType: 'MONEY' }, { defaultValue: s(501) }, { position: -1 }, { position: 0.5 }, { fakerProvider: s(501) }]],
  ['updateColumn', updateColumnSchema, {}, [{ defaultValue: null }], [{ dataType: 'uuid' }, { name: '' }]],
  ['createRelationship', createRelationshipSchema, ends,
    [{ maxCardinality: 1 }], [{ sourceTableId: 'x' }, { minCardinality: -1 }, { maxCardinality: 0 }, { onDelete: 'DROP' }, { relationshipType: '1:1' }]],
  ['updateRelationship', updateRelationshipSchema, {}, [{ onDelete: 'SET_NULL' }], [{ targetColumnId: 'x' }]],
  ['replaceSchema', replaceSchemaSchema, { name: 'n', tables: [replaceTable], relationships: [{ id, ...ends }] },
    [{ tables: [], relationships: [] }],
    [{ tables: undefined }, { tables: [{ ...replaceTable, id: 'x' }] }, { tables: [{ ...replaceTable, name: 'x;' }] }, { relationships: [{ id }] },
      { tables: [{ ...replaceTable, columns: [{ id, name: 'x"' }] }] }]],
  ['querySchemas', querySchemasSchema, {}, [{ search: s(100) }], [{ search: s(101) }]],
  ['pagination', paginationQuerySchema, {}, [{ limit: '100' }], [{ limit: '0' }, { limit: '101' }, { offset: '-1' }, { offset: '1.5' }, { limit: 'x' }]],
  ['startGeneration', startGenerationSchema, { schemaId: id },
    [{ batchSize: 100_000 }, { tableRowCounts: { [id]: 100_000 } }, { exportFormat: 'DIRECT_SEED', connectionId: id }],
    [{ schemaId: 'x' }, { batchSize: 0 }, { batchSize: 100_001 }, { tableRowCounts: { [id]: 100_001 } }, { tableRowCounts: { users: 1 } },
      { exportFormat: 'XML' }, { exportFormat: 'DIRECT_SEED' }, { seed: 1.5 }]],
  ['previewMigration', previewMigrationSchema, { schemaId: id }, [{ mode: 'replace' }], [{ mode: 'drop' }, { dialect: 'sqlite' }]],
  ['createMigrationJob', createMigrationJobSchema, { schemaId: id, format: 'SQL_FILE', dialect: 'mysql' },
    [{ format: 'DIRECT_APPLY', connectionId: id }], [{ format: 'ZIP' }, { format: undefined }, { dialect: undefined }, { format: 'DIRECT_APPLY', connectionId: 'x' }]],
];

describe.each(RULES)('%sSchema', (_name, schema, valid, accepted, refused) => {
  it('accepts valid requests', () => {
    for (const change of [{}, ...accepted]) expect([change, schema.safeParse({ ...valid, ...change }).success]).toEqual([change, true]);
  });

  it('refuses invalid ones', () => {
    for (const change of refused) expect([change, schema.safeParse({ ...valid, ...change }).success]).toEqual([change, false]);
    expect(schema.safeParse(null).success).toBe(false);
  });

  it('drops fields it does not know', () => {
    expect(schema.parse({ ...valid, userId: 'someone else' })).not.toHaveProperty('userId');
  });
});

describe('defaults', () => {
  it.each([
    ['column', createColumnSchema, { tableId: id, name: 'c' },
      { dataType: 'TEXT', isPrimaryKey: false, isNullable: true, isUnique: false, isForeignKey: false, position: 0 }],
    ['relationship', createRelationshipSchema, ends, { relationshipType: 'ONE_TO_MANY', minCardinality: 0, maxCardinality: 1, onDelete: 'NO_ACTION' }],
    ['generation', startGenerationSchema, { schemaId: id }, { tableRowCounts: {}, batchSize: 10, exportFormat: 'SQL', dialect: 'postgresql', locale: 'en', realistic: true, difficult: 0, facts: [] }],
    ['preview', previewMigrationSchema, { schemaId: id }, { dialect: 'postgresql', mode: 'safe' }],
    ['pagination', paginationQuerySchema, {}, { offset: 0, limit: 20 }],
  ])('%s', (_name, schema: ZodType, input, defaults) => {
    expect(schema.parse(input)).toEqual({ ...input, ...defaults });
  });

  it('an update never fills in fields that were not sent', () => {
    for (const schema of [updateTableSchema, updateColumnSchema, updateRelationshipSchema, updateConnectionSchema]) {
      expect(schema.parse({})).toEqual({});
    }
  });
});
