import { mysqlTypes, postgresTypes } from './db-snapshot';

// Reading real databases is tested in test/integration/evolve.int-spec.ts
describe('types a database column can stand for', () => {
  it.each([
    ['character varying(20)', ['VARCHAR']], ['character(3)', ['VARCHAR']], ['citext', ['TEXT']], ['smallint', ['INTEGER']],
    ['numeric(12,4)', ['DECIMAL']], ['double precision', ['DECIMAL']], ['timestamp(3) without time zone', ['TIMESTAMP']],
    ['jsonb', ['JSON']], ['text[]', []], ['mood', []], ['bytea', []], ['time without time zone', []],
  ])('PostgreSQL %s', (type, expected) => expect(postgresTypes(type)).toEqual(expected));

  it.each([
    ['char(36)', 'token', ['UUID', 'VARCHAR']], ['varchar(36)', 'user_id', ['UUID', 'VARCHAR']], ['varchar(36)', 'code', ['VARCHAR', 'UUID']],
    ['tinyint(1)', 'on', ['BOOLEAN']], ['tinyint(4)', 'n', ['INTEGER']], ['int unsigned', 'n', ['INTEGER']], ['int(11)', 'n', ['INTEGER']],
    ['decimal(12,4)', 'n', ['DECIMAL']], ['longtext', 't', ['TEXT']], ["enum('a','b')", 'e', []], ['blob', 'b', []],
  ])('MySQL %s %s', (type, name, expected) => expect(mysqlTypes(type, name)).toEqual(expected));
});
