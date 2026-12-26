import { MAX_VERSIONS, SCHEMA_TEMPLATES, type ReplaceSchemaRequest, type SchemaComparison, type SchemaVersion } from '@relatrix/contracts';
import { startApp, type TestApp, type TestUser } from './support/app';
import { mysqlConnection, mysqlUrl, queryMysql, resetMysql } from './support/mysql';
import { createShop, shopDesign } from './support/shop-schema';
import { queryTarget, resetTarget, targetConnection } from './support/target-db';

jest.mock('../../src/integrations/target-db/ssrf-guard', () => ({
  resolvePublicAddress: async () => '127.0.0.1',
}));

type Tables = ReplaceSchemaRequest['tables'];
type Body = { name: string; tables: Tables; relationships: ReplaceSchemaRequest['relationships'] };

const DATABASES = [
  { dialect: 'postgresql', connection: targetConnection, query: queryTarget, reset: resetTarget, q: '"' },
  ...(mysqlUrl() ? [{ dialect: 'mysql', connection: mysqlConnection, query: queryMysql, reset: resetMysql, q: '`' }] : []),
];

describe.each(DATABASES)('changing a $dialect database', ({ dialect, connection, query, reset }) => {
  let t: TestApp;
  let user: TestUser;
  let connectionId: string;
  let schemaId: string;
  let ids: ReturnType<typeof shopDesign>['id'];
  let body: Body;
  const isPg = dialect === 'postgresql';

  beforeAll(async () => {
    t = await startApp();
    user = await t.newUser();
    connectionId = (await user.post('/connections', connection()).expect(201)).body.data.id;
  });
  beforeEach(async () => {
    await reset();
    const shop = await createShop(user);
    schemaId = shop.schema.id;
    ids = shop.id;
    body = shop.body as unknown as Body;
  });
  afterAll(() => t.app.close());

  const compare = async (): Promise<SchemaComparison> =>
    (await user.post('/migration/compare', { schemaId, connectionId }).expect(200)).body.data;
  const update = (c: SchemaComparison, extra: object = {}) =>
    user.post('/migration/update', { schemaId, connectionId, fingerprint: c.fingerprint, ...extra });
  const save = () => user.put(`/schemas/${schemaId}`, body).expect(200);
  const apply = () => user.post('/migration/jobs', { schemaId, connectionId, format: 'DIRECT_APPLY' }).expect(201);
  const table = (id: string) => body.tables.find((x) => x.id === id)!;
  const column = (tableId: string, name: string) => table(tableId).columns.find((c) => c.name === name)!;
  const newId = () => crypto.randomUUID();

  /** Updates the database, and checks that nothing is left to do. */
  async function evolve(): Promise<SchemaComparison> {
    await save();
    const comparison = await compare();
    const res = await update(comparison, { allowDataLoss: true });
    if (res.status !== 201) throw new Error(`${res.body.error?.message}\n${comparison.fullSql}`);
    expect(await compare()).toMatchObject({ changes: [], fullSql: '' });
    return comparison;
  }
  const seed = () =>
    query(`INSERT INTO users (id, email) VALUES ('11111111-1111-4111-8111-111111111111', 'a@example.com');
           INSERT INTO orders (id, user_id) VALUES ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111')`);

  it('finds no difference right after applying the design', async () => {
    await apply();
    expect(await compare()).toMatchObject({ dialect, changes: [], notes: [], fullSql: '' });
  });

  it('creates everything in an empty database', async () => {
    const { changes } = await evolve();
    expect(changes.every((c) => c.risk === 'safe')).toBe(true);
  });

  it('imports a database into a design that matches it', async () => {
    await apply();
    const { schema, notes } = (await user.post('/schemas/import', { connectionId, name: 'copy' }).expect(201)).body.data;
    expect(schema.tables.map((x: { name: string }) => x.name).sort()).toEqual(['everything', 'orders', 'users']);
    expect(schema.relationships).toMatchObject([{ onDelete: 'CASCADE' }]);
    expect(notes).toEqual([]);
    const types = schema.tables.find((x: { name: string }) => x.name === 'everything').columns.map((c: { name: string; dataType: string }) => [c.name, c.dataType]);
    for (const [name, type] of types) if (name !== 'id') expect([name, type]).toEqual([name, name.slice(4).toUpperCase()]);
    schemaId = schema.id;
    expect(await compare()).toMatchObject({ changes: [], notes: [] });
    const { data } = (await user.get(`/schemas/${schemaId}/versions`).expect(200)).body;
    expect(data).toMatchObject([{ reason: 'imported', label: `Imported from ${connection().name}`, tableCount: 3 }]);
  });

  it('adds columns, tables and links, and keeps the rows', async () => {
    await apply();
    await seed();
    const reviews = newId();
    table(ids.users).columns.push(
      { id: newId(), name: 'age', dataType: 'INTEGER', position: 5 },
      { id: newId(), name: 'plan', dataType: 'VARCHAR', isNullable: false, defaultValue: 'free', position: 6 },
      { id: newId(), name: 'number', dataType: 'SERIAL', position: 7 },
    );
    const userColumn = newId();
    body.tables.push({
      id: reviews, name: 'reviews', displayName: 'Reviews',
      columns: [
        { id: newId(), name: 'id', dataType: 'SERIAL', isPrimaryKey: true, isNullable: false },
        { id: userColumn, name: 'user_id', dataType: 'UUID', isForeignKey: true, position: 1 },
      ],
    });
    body.relationships.push({ id: newId(), sourceTableId: reviews, sourceColumnId: userColumn, targetTableId: ids.users, targetColumnId: ids.userId, onDelete: 'SET_NULL' });
    const { changes } = await evolve();
    expect(changes.map((c) => c.risk)).not.toContain('loses_data');
    expect(await query('SELECT email, age, plan, number FROM users')).toEqual([{ email: 'a@example.com', age: null, plan: 'free', number: 1 }]);
    expect(await query('SELECT id FROM orders')).toHaveLength(1);
  });

  it('renames instead of dropping, because it knows what was applied before', async () => {
    await apply();
    await seed();
    table(ids.users).name = 'customers';
    column(ids.users, 'email').name = 'mail';
    column(ids.orders, 'user_id').name = 'customer_id';
    const { changes } = await evolve();
    expect(changes.map((c) => c.summary).sort()).toEqual(['Rename email to mail', 'Rename table users to customers', 'Rename user_id to customer_id']);
    expect(await query('SELECT mail FROM customers JOIN orders ON customers.id = orders.customer_id')).toEqual([{ mail: 'a@example.com' }]);
  });

  it('drops only after a yes, and only what the design had', async () => {
    await apply();
    await seed();
    await query('ALTER TABLE users ADD COLUMN legacy INT; CREATE TABLE elsewhere (id INT)');
    body.tables = body.tables.filter((x) => x.id !== ids.orders);
    body.relationships = [];
    table(ids.users).columns = table(ids.users).columns.filter((c) => c.name !== 'email');
    await save();
    const comparison = await compare();
    expect(comparison.changes).toMatchObject([
      { table: 'orders', risk: 'loses_data' },
      { table: 'users', column: 'email', risk: 'loses_data' },
    ]);
    expect(comparison.notes.join(' ')).toMatch(/elsewhere.*legacy/);
    expect((await update(comparison).expect(400)).body.error.message).toContain('deletes data');
    expect(await query('SELECT email FROM users')).toHaveLength(1);
    await update(comparison, { allowDataLoss: true }).expect(201);
    expect((await compare()).changes).toEqual([]);
    expect(await query('SELECT legacy FROM users')).toHaveLength(1);
    expect(await query('SELECT * FROM elsewhere')).toEqual([]);
    await expect(query('SELECT * FROM orders')).rejects.toThrow();
  });

  it('changes types, and converts the values', async () => {
    await apply();
    await query(
      `INSERT INTO everything (id, col_integer, col_boolean, col_date, col_decimal, col_varchar) VALUES ('33333333-3333-4333-8333-333333333333', 7, TRUE, '2024-02-03', 12.5, '42')`,
    );
    for (const [name, dataType] of [['integer', 'BIGINT'], ['boolean', 'INTEGER'], ['date', 'TIMESTAMP'], ['decimal', 'VARCHAR'], ['varchar', 'INTEGER'], ['text', 'VARCHAR'], ['bigint', 'DECIMAL'], ['uuid', 'TEXT']] as const) {
      column(ids.everything, `col_${name}`).dataType = dataType;
    }
    const { changes } = await evolve();
    expect(changes).toHaveLength(8);
    const [row] = await query('SELECT col_integer, col_boolean, col_decimal, col_varchar FROM everything');
    expect({ ...row, col_integer: Number(row.col_integer) }).toEqual({ col_integer: 7, col_boolean: 1, col_decimal: '12.50', col_varchar: 42 });
  });

  it('refuses values that do not fit, and says so', async () => {
    await apply();
    await seed();
    column(ids.users, 'email').dataType = 'INTEGER';
    await save();
    const comparison = await compare();
    expect(comparison.changes).toMatchObject([{ risk: 'may_fail' }]);
    const { body: refused } = await update(comparison).expect(400);
    expect(refused.error.message).toMatch(isPg ? /nothing was changed: .*a@example\.com/ : /refused part of the update: .*a@example\.com/);
    expect(await query('SELECT email FROM users')).toEqual([{ email: 'a@example.com' }]);
    const jobs = (await user.get('/migration/jobs').expect(200)).body.data;
    expect(jobs[0]).toMatchObject({ status: 'failed', config: { mode: 'update' }, errorInfo: { message: expect.any(String) } });
  });

  it('changes a key that foreign keys point at', async () => {
    await apply();
    await seed();
    column(ids.users, 'id').dataType = 'VARCHAR';
    column(ids.orders, 'user_id').dataType = 'VARCHAR';
    column(ids.users, 'email').isUnique = false;
    body.relationships[0].onDelete = 'RESTRICT';
    await evolve();
    expect(await query('SELECT 1 FROM users JOIN orders ON users.id = orders.user_id')).toHaveLength(1);
    await expect(query('DELETE FROM users')).rejects.toThrow(/foreign key/i);
  });

  it('moves the primary key, and starts and stops numbering', async () => {
    await apply();
    await query("INSERT INTO everything (id, col_integer, col_bigint) VALUES ('33333333-3333-4333-8333-333333333333', 7, 1)");
    Object.assign(column(ids.everything, 'col_serial'), { dataType: 'INTEGER' });
    Object.assign(column(ids.everything, 'id'), { isPrimaryKey: false, isNullable: true });
    Object.assign(column(ids.everything, 'col_integer'), { dataType: 'SERIAL', isPrimaryKey: true, isNullable: false });
    await evolve();
    await query('INSERT INTO everything (col_bigint) VALUES (2)');
    expect(await query('SELECT col_integer FROM everything ORDER BY col_integer')).toEqual([{ col_integer: 7 }, { col_integer: 8 }]);

    Object.assign(column(ids.everything, 'col_integer'), { dataType: 'INTEGER', isPrimaryKey: false, isNullable: true });
    Object.assign(column(ids.everything, 'col_bigint'), { isPrimaryKey: true, isNullable: false });
    await evolve();
    await query('INSERT INTO everything (col_bigint) VALUES (3)');
    expect(await query('SELECT col_integer FROM everything WHERE col_bigint = 3')).toEqual([{ col_integer: null }]);

    // Drops a column that numbers itself and is the key
    Object.assign(column(ids.everything, 'col_integer'), { dataType: 'TEXT' });
    await evolve();
  });

  it('drops a self-numbering primary key column', async () => {
    const counters = newId();
    const code = { id: newId(), name: 'code', dataType: 'INTEGER' as const, isPrimaryKey: false, isNullable: true, position: 1 };
    body.tables.push({ id: counters, name: 'counters', displayName: 'Counters', columns: [{ id: newId(), name: 'id', dataType: 'SERIAL', isPrimaryKey: true, isNullable: false }, code] });
    await evolve();
    table(counters).columns = [{ ...code, isPrimaryKey: true, isNullable: false }];
    await evolve();
  });

  it('changes what may be empty, unique and default', async () => {
    await apply();
    await seed();
    Object.assign(column(ids.users, 'email'), { isNullable: false, isUnique: false, defaultValue: 'it is (a) "test"\'s' });
    Object.assign(column(ids.everything, 'col_integer'), { isUnique: true, defaultValue: '5' });
    Object.assign(column(ids.everything, 'col_boolean'), { defaultValue: 'true' });
    Object.assign(column(ids.everything, 'col_timestamp'), { defaultValue: 'now()' });
    // Text with spaces needs its quotes in a design
    column(ids.users, 'email').defaultValue = "'it is (a) test''s'";
    await evolve();
    await query("INSERT INTO users (id) VALUES ('44444444-4444-4444-8444-444444444444')");
    expect(await query("SELECT email FROM users WHERE id LIKE '4444%'".replace('id LIKE', isPg ? 'id::text LIKE' : 'id LIKE'))).toEqual([{ email: "it is (a) test's" }]);

    Object.assign(column(ids.users, 'email'), { isNullable: true, defaultValue: null });
    Object.assign(column(ids.everything, 'col_integer'), { isUnique: false, defaultValue: null });
    const { changes } = await evolve();
    expect(changes.map((c) => c.summary)).toEqual(expect.arrayContaining(['Let email be empty', 'Remove the default of email', 'Allow the same col_integer more than once']));
  });

  it('refuses an update that was not the one reviewed', async () => {
    await apply();
    table(ids.users).columns.push({ id: newId(), name: 'age', dataType: 'INTEGER' });
    await save();
    const old = await compare();
    table(ids.users).columns.push({ id: newId(), name: 'height', dataType: 'INTEGER' });
    await save();
    await update(old).expect(409);
    await update(await compare()).expect(201);
    expect((await update(await compare()).expect(400)).body.error.message).toContain('already matches');
  });

  it('imports what a design can hold, and says what it left out', async () => {
    await query(
      isPg
        ? `CREATE TYPE mood AS ENUM ('ok', 'bad');
           CREATE TABLE parents (a INT, b INT, PRIMARY KEY (a, b));
           CREATE TABLE people (id BIGSERIAL PRIMARY KEY, mood mood DEFAULT 'ok', code VARCHAR(10) DEFAULT 'in use', "odd name" INT,
             first TEXT, shout TEXT GENERATED ALWAYS AS (upper(first)) STORED, at TIMESTAMP(3) DEFAULT now(), n SMALLINT DEFAULT '-1',
             a INT, b INT, tags TEXT[], FOREIGN KEY (a, b) REFERENCES parents (a, b), UNIQUE (a, code));
           CREATE UNIQUE INDEX people_first ON people (first); CREATE UNIQUE INDEX partial ON people (n) WHERE n > 0;
           CREATE TABLE "Bad-Table" (id INT);
           CREATE TABLE pets (id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, person_id BIGINT UNIQUE REFERENCES people (id) ON DELETE CASCADE);`
        : `CREATE TABLE parents (a INT, b INT, PRIMARY KEY (a, b));
           CREATE TABLE people (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, mood ENUM('ok','bad') DEFAULT 'ok', code VARCHAR(10) DEFAULT 'in use' COMMENT 'it''s', \`odd name\` INT,
             first VARCHAR(255), shout VARCHAR(255) GENERATED ALWAYS AS (upper(first)) STORED, at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), n SMALLINT DEFAULT -1,
             a INT, b INT, tags SET('x','y'), FOREIGN KEY (a, b) REFERENCES parents (a, b), UNIQUE (a, code), UNIQUE (first)) COLLATE utf8mb4_bin;
           CREATE TABLE \`Bad-Table\` (id INT);
           CREATE TABLE pets (id INT AUTO_INCREMENT PRIMARY KEY, person_id BIGINT UNSIGNED UNIQUE, FOREIGN KEY (person_id) REFERENCES people (id) ON DELETE CASCADE);`,
    );
    const { schema, notes } = (await user.post('/schemas/import', { connectionId, name: 'found' }).expect(201)).body.data;
    const all = notes.join('\n');
    for (const part of ['Bad-Table', 'odd name', 'shout', 'mood (', 'tags (', 'code (', 'people.id numbers itself', 'a + code', 'a + b']) expect(all).toContain(part);
    const people = schema.tables.find((x: { name: string }) => x.name === 'people');
    const byName = Object.fromEntries(people.columns.map((c: { name: string }) => [c.name, c]));
    expect(byName).toMatchObject({
      id: { dataType: 'BIGINT', isPrimaryKey: true }, mood: { dataType: 'TEXT' }, code: { dataType: 'VARCHAR', defaultValue: "'in use'" },
      first: { isUnique: true }, at: { dataType: 'TIMESTAMP', defaultValue: 'now()' }, n: { dataType: 'INTEGER', defaultValue: '-1', isUnique: false },
    });
    expect(schema.relationships).toMatchObject([{ relationshipType: 'ONE_TO_ONE', maxCardinality: 1, onDelete: 'CASCADE' }]);

    // Nothing to change, and a change leaves the rest as it was
    schemaId = schema.id;
    expect((await compare()).changes).toEqual([]);
    byName.at.isNullable = false;
    byName.code.isNullable = false;
    const toys = newId();
    const owner = newId();
    schema.tables.push({ id: toys, name: 'toys', displayName: 'Toys', color: '#6366f1', columns: [{ id: owner, name: 'person_id', dataType: 'BIGINT', isForeignKey: true }] });
    schema.relationships.push({ id: newId(), sourceTableId: toys, sourceColumnId: owner, targetTableId: people.id, targetColumnId: byName.id.id });
    body = schema;
    expect((await evolve()).changes).toHaveLength(4);
    await query("INSERT INTO people (first) VALUES ('ada')");
    expect(await query('SELECT code, shout, n FROM people')).toEqual([{ code: 'in use', shout: 'ADA', n: -1 }]);
    if (!isPg) {
      const [{ ddl }] = (await query('SHOW CREATE TABLE people')).map((r) => ({ ddl: (r as Record<string, string>)['Create Table'] }));
      expect(ddl).toMatch(/`code` varchar\(10\).*NOT NULL DEFAULT 'in use' COMMENT 'it''s'/);
      expect(ddl).toMatch(/`at` datetime\(3\) NOT NULL DEFAULT CURRENT_TIMESTAMP\(3\) ON UPDATE CURRENT_TIMESTAMP\(3\)/);
    }
  });

  it('writes the SQL from one version to the next, and goes back', async () => {
    const version = (await user.post(`/schemas/${schemaId}/versions`, { label: 'First' }).expect(201)).body.data as SchemaVersion;
    expect(version).toMatchObject({ reason: 'saved', label: 'First', tableCount: 3 });
    const between = async () => (await user.post('/migration/compare', { schemaId, versionId: version.id, dialect }).expect(200)).body.data as SchemaComparison;
    expect((await between()).changes).toEqual([]);
    await apply();
    await seed();
    column(ids.users, 'email').name = 'mail';
    table(ids.orders).columns.push({ id: newId(), name: 'total', dataType: 'DECIMAL' });
    await save();
    const difference = await between();
    expect(difference.changes.map((c) => c.summary)).toEqual(['Rename email to mail', 'Add total (DECIMAL(10,2))']);
    await query(difference.fullSql);
    expect((await compare()).changes).toEqual([]);

    const restored = (await user.post(`/schemas/${schemaId}/versions/${version.id}/restore`).expect(200)).body.data;
    expect(restored.tables.flatMap((x: { columns: Array<{ name: string }> }) => x.columns.map((c) => c.name))).toContain('email');
    const versions = (await user.get(`/schemas/${schemaId}/versions`).expect(200)).body.data as SchemaVersion[];
    expect(versions.map((v) => v.reason)).toEqual(['restored', 'applied', 'saved']);
    expect(await between()).toMatchObject({ changes: [] });
  });
});

describe('kept versions', () => {
  let t: TestApp;
  beforeAll(async () => void (t = await startApp()));
  afterAll(() => t.app.close());

  it('drops the oldest past the limit, but not the last one that matched a database', async () => {
    await resetTarget();
    const user = await t.newUser();
    const { schema } = await createShop(user);
    const connectionId = (await user.post('/connections', targetConnection()).expect(201)).body.data.id;
    await user.post('/migration/jobs', { schemaId: schema.id, connectionId, format: 'DIRECT_APPLY' }).expect(201);
    for (let i = 0; i < MAX_VERSIONS + 2; i++) await user.post(`/schemas/${schema.id}/versions`, { label: `v${i}` }).expect(201);
    const versions = (await user.get(`/schemas/${schema.id}/versions`).expect(200)).body.data as SchemaVersion[];
    expect(versions).toHaveLength(MAX_VERSIONS + 1);
    expect(versions.map((v) => v.label)).not.toContain('v1');
    expect(versions.at(-1)).toMatchObject({ reason: 'applied' });
    expect(Object.keys(versions[0]).sort()).toEqual(['createdAt', 'id', 'label', 'reason', 'tableCount', 'version']);
  });

  it('starts a schema from a template, which any database takes', async () => {
    const user = await t.newUser();
    for (const template of Object.keys(SCHEMA_TEMPLATES)) {
      await resetTarget();
      const schema = (await user.post('/schemas', { name: template, template }).expect(201)).body.data;
      expect(schema.tables.length).toBeGreaterThan(3);
      expect((await user.post(`/schemas/${schema.id}/validate`).expect(200)).body.data.issues.filter((i: { level: string }) => i.level === 'error')).toEqual([]);
      const connectionId = (await user.post('/connections', targetConnection()).expect(201)).body.data.id;
      await user.post('/migration/jobs', { schemaId: schema.id, connectionId, format: 'DIRECT_APPLY' }).expect(201);
      expect((await user.post('/migration/compare', { schemaId: schema.id, connectionId }).expect(200)).body.data).toMatchObject({ changes: [], notes: [] });
    }
  });

  it('refuses an empty database, and one it cannot reach', async () => {
    await resetTarget();
    const user = await t.newUser();
    const importFrom = async (connection: object) => {
      const connectionId = (await user.post('/connections', connection).expect(201)).body.data.id;
      return (await user.post('/schemas/import', { connectionId, name: 'x' }).expect(400)).body.error.message;
    };
    expect(await importFrom(targetConnection())).toContain('no tables');
    expect(await importFrom({ ...targetConnection(), port: 1 })).toContain('Could not read the database');
    expect((await user.get('/schemas').expect(200)).body.data).toEqual([]);
  });
});
