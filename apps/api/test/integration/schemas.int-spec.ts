import { randomUUID } from 'crypto';
import { CODE_FORMATS, type RecipeFile, type Schema, type ValidationResult } from '@relatrix/contracts';
import { MISSING_ID, startApp, type TestApp, type TestUser } from './support/app';
import { createShop, shopDesign } from './support/shop-schema';

describe('schemas', () => {
  let t: TestApp;
  let user: TestUser;
  beforeAll(async () => {
    t = await startApp();
  });
  beforeEach(async () => {
    user = await t.newUser();
  });
  afterAll(() => t.app.close());

  const create = async (name = 'shop') => (await user.post('/schemas', { name }).expect(201)).body.data as Schema;
  const load = async (id: string) => (await user.get(`/schemas/${id}`).expect(200)).body.data as Schema;

  it('writes the design as code, in every format', async () => {
    const { id } = (await createShop(user)).schema;
    for (const format of CODE_FORMATS) {
      const files: RecipeFile[] = (await user.get(`/schemas/${id}/code?format=${format}`).expect(200)).body.data;
      expect(files.map((f) => f.content).join()).toContain('everything');
    }
    const mysql = await user.get(`/schemas/${id}/code?format=typeorm&dialect=mysql`).expect(200);
    expect(mysql.body.data[0].content).toContain("type: 'datetime'");
    await user.get(`/schemas/${id}/code?format=java`).expect(400);
    await (await t.newUser()).get(`/schemas/${id}/code?format=dbml`).expect(403);
  });

  describe('the schema itself', () => {
    it('creates, reads, updates and deletes', async () => {
      const schema = await create();
      expect(schema).toMatchObject({ name: 'shop', description: null, version: 1, tables: [], relationships: [] });
      await user.patch(`/schemas/${schema.id}`, { description: 'Hi' }).expect(200);
      expect(await load(schema.id)).toMatchObject({ name: 'shop', description: 'Hi' });
      expect((await user.delete(`/schemas/${schema.id}`).expect(200)).body.data).toEqual({ id: schema.id });
      await user.get(`/schemas/${schema.id}`).expect(404);
    });

    it.each([{}, { name: '' }, { name: '1st' }, { name: 'a b' }, { name: 'x"; DROP' }, { name: 'a'.repeat(64) }])(
      'refuses to create %j', async (body) => {
        await user.post('/schemas', body).expect(400);
      },
    );

    it('answers 400 for an ID that is not a UUID and 404 for a missing one', async () => {
      await user.get('/schemas/abc').expect(400);
      await user.get(`/schemas/${MISSING_ID}`).expect(404);
      await user.patch(`/schemas/${MISSING_ID}`, { name: 'x' }).expect(404);
      await user.delete(`/schemas/${MISSING_ID}`).expect(404);
      await user.post(`/schemas/${MISSING_ID}/validate`).expect(404);
    });

    it('lists with counts, pages and search', async () => {
      await createShop(user);
      await create('blog');
      await create('bookshop');
      const all = (await user.get('/schemas').expect(200)).body;
      expect(all.meta).toEqual({ total: 3, offset: 0, limit: 20 });
      expect(all.data.map((s: { name: string }) => s.name)).toEqual(['shop', 'blog', 'bookshop']);
      expect(all.data[0]).toMatchObject({ tableCount: 3, relationshipCount: 1 });
      expect(all.data[1]).toMatchObject({ tableCount: 0, relationshipCount: 0 });

      const page = (await user.get('/schemas?offset=1&limit=1')).body;
      expect(page).toMatchObject({ meta: { total: 3, offset: 1, limit: 1 }, data: [{ name: 'blog' }] });
      const found = (await user.get('/schemas?search=SHOP')).body;
      expect(found.meta.total).toBe(2);
      for (const query of ['limit=0', 'limit=101', 'offset=-1', 'limit=x']) await user.get(`/schemas?${query}`).expect(400);
    });

    // _ is a wildcard in ILIKE and the most common separator in these names
    it('search takes _ literally', async () => {
      await create('user_data');
      await create('userXdata');
      expect((await user.get('/schemas?search=user_data')).body.meta.total).toBe(1);
    });
    it.each(['%', '\\\\'])('search takes %s literally', async (search) => {
      await create('user_data');
      expect((await user.get(`/schemas?search=${encodeURIComponent(search)}`).expect(200)).body.meta.total).toBe(0);
    });
  });

  describe('tables', () => {
    it('adds one with its columns, or nothing if a column is refused', async () => {
      const { id } = await create();
      const cols = [{ name: 'id', dataType: 'UUID', isPrimaryKey: true, isNullable: false }, { name: 'email', position: 1 }];
      const added = (await user.post(`/schemas/${id}/tables`, { name: 'users', columns: cols }).expect(201)).body.data as Schema;
      expect(added.version).toBe(2);
      expect(added.tables[0].columns).toMatchObject([cols[0], { name: 'email', dataType: 'TEXT' }]);
      await user.post(`/schemas/${id}/tables`, { name: 'x', columns: [{ name: '1 bad' }] }).expect(400);
      expect((await user.get(`/schemas/${id}`)).body.data.tables).toHaveLength(1);
    });

    it('adds with defaults, updates and deletes, bumping the version', async () => {
      const { id } = await create();
      const added = (await user.post(`/schemas/${id}/tables`, { name: 'users' }).expect(201)).body.data as Schema;
      expect(added.version).toBe(2);
      expect(added.tables).toEqual([
        { id: expect.any(String), schemaId: id, name: 'users', displayName: 'users', color: '#6366f1', positionX: 0, positionY: 0, columns: [] },
      ]);
      const path = `/schemas/${id}/tables/${added.tables[0].id}`;
      const moved = (await user.patch(path, { positionX: 12.5, color: '#FF0000' }).expect(200)).body.data as Schema;
      expect(moved.tables[0]).toMatchObject({ name: 'users', positionX: 12.5, color: '#FF0000' });
      expect((await user.delete(path).expect(200)).body.data).toMatchObject({ version: 4, tables: [] });
      await user.delete(path).expect(404);
      await user.patch(path, { name: 'x' }).expect(404);
    });

    it('takes columns and relationships with it', async () => {
      const { schema, id } = await createShop(user);
      const after = (await user.delete(`/schemas/${schema.id}/tables/${id.users}`).expect(200)).body.data as Schema;
      expect(after.tables).toHaveLength(2);
      expect(after.relationships).toEqual([]);
    });
  });

  describe('columns', () => {
    it('adds, updates and deletes, in position order', async () => {
      const { schema, id } = await createShop(user);
      const base = `/schemas/${schema.id}/columns`;
      const users = (s: Schema) => s.tables.find((x) => x.id === id.users)!.columns;
      await user.post(base, { tableId: id.users, name: 'last', position: 9 }).expect(201);
      const added = (await user.post(base, { tableId: id.users, name: 'middle', position: 5, dataType: 'JSON' }).expect(201)).body.data;
      expect(users(added).map((c) => c.name)).toEqual(['id', 'email', 'middle', 'last']);
      expect(users(added)[2]).toMatchObject({ dataType: 'JSON', isNullable: true, isPrimaryKey: false, defaultValue: null });

      const path = `${base}/${users(added)[2].id}`;
      await user.patch(path, { defaultValue: '{}' }).expect(200);
      const cleared = (await user.patch(path, { defaultValue: null, name: 'meta' }).expect(200)).body.data;
      expect(users(cleared)[2]).toMatchObject({ name: 'meta', defaultValue: null, dataType: 'JSON' });
      await user.delete(path).expect(200);
      await user.delete(path).expect(404);
      await user.patch(path, { name: 'x' }).expect(404);
    });

    it("cannot reach into another of the user's schemas", async () => {
      const [a, b] = [await createShop(user), await createShop(user)];
      const base = `/schemas/${a.schema.id}`;
      await user.post(`${base}/columns`, { tableId: b.id.users, name: 'x' }).expect(404);
      await user.patch(`${base}/columns/${b.id.email}`, { name: 'x' }).expect(404);
      await user.delete(`${base}/columns/${b.id.email}`).expect(404);
      await user.patch(`${base}/tables/${b.id.users}`, { name: 'x' }).expect(404);
      await user.delete(`${base}/relationships/${b.id.relationship}`).expect(404);
      expect(await load(b.schema.id)).toEqual(b.schema);
    });
  });

  describe('relationships', () => {
    it('adds, updates and deletes', async () => {
      const { schema, id } = await createShop(user);
      const base = `/schemas/${schema.id}/relationships`;
      const path = `${base}/${id.relationship}`;
      const changed = (await user.patch(path, { onDelete: 'SET_NULL' }).expect(200)).body.data as Schema;
      expect(changed.relationships[0]).toMatchObject({ onDelete: 'SET_NULL', sourceTableId: id.orders });
      expect((await user.delete(path).expect(200)).body.data.relationships).toEqual([]);
      await user.delete(path).expect(404);
      await user.patch(path, { onDelete: 'CASCADE' }).expect(404);

      const ends = { sourceTableId: id.orders, sourceColumnId: id.orderUser, targetTableId: id.users, targetColumnId: id.userId };
      const added = (await user.post(base, ends).expect(201)).body.data as Schema;
      expect(added.relationships).toEqual([
        { id: expect.any(String), schemaId: schema.id, ...ends, relationshipType: 'ONE_TO_MANY', minCardinality: 0, maxCardinality: 1, onDelete: 'NO_ACTION' },
      ]);
    });

    it('refuses ends that do not belong together', async () => {
      const [a, b] = [await createShop(user), await createShop(user)];
      const base = `/schemas/${a.schema.id}/relationships`;
      const ends = { sourceTableId: a.id.orders, sourceColumnId: a.id.orderUser, targetTableId: a.id.users, targetColumnId: a.id.userId };
      await user.post(base, { ...ends, targetColumnId: a.id.orderId }).expect(400);
      await user.post(base, { ...ends, targetTableId: b.id.users, targetColumnId: b.id.userId }).expect(400);
      await user.patch(`${base}/${a.id.relationship}`, { targetTableId: a.id.orders }).expect(400);
    });
  });

  describe('saving the whole schema', () => {
    it('stores exactly what was sent', async () => {
      const { schema, body } = await createShop(user);
      expect(schema).toMatchObject({ name: 'shop', description: 'A shop', version: 2 });
      expect(schema.tables.map((x) => x.name).sort()).toEqual(['everything', 'orders', 'users']);
      expect(schema.relationships).toMatchObject(body.relationships);
    });

    it('updates what stayed, adds what is new and removes the rest', async () => {
      const { schema, id, body } = await createShop(user);
      const users = body.tables.find((x) => x.id === id.users)!;
      const kept = { ...users, name: 'people', columns: [users.columns[0], { id: randomUUID(), name: 'nick', position: 1 }] };
      const saved = (await user.put(`/schemas/${schema.id}`, { name: 'v2', tables: [kept], relationships: [] }).expect(200)).body.data as Schema;
      expect(saved).toMatchObject({ name: 'v2', description: null, version: 3, relationships: [] });
      expect(saved.tables.map((x) => [x.id, x.name])).toEqual([[id.users, 'people']]);
      expect(saved.tables[0].columns.map((c) => c.name)).toContain('nick');
    });

    // Tables and relationships missing from a save are deleted; columns are not
    it('removes every column of a table saved without any, and moves one between tables', async () => {
      const { schema, id, body } = await createShop(user);
      const email = body.tables.find((x) => x.id === id.users)!.columns[1];
      const tables = body.tables.map((x) =>
        x.id === id.everything ? { ...x, columns: [email] } : x.id === id.orders ? { ...x, columns: [] } : { ...x, columns: x.columns.slice(0, 1) },
      );
      const saved = (await user.put(`/schemas/${schema.id}`, { ...body, tables, relationships: [] }).expect(200)).body.data as Schema;
      const names = Object.fromEntries(saved.tables.map((x) => [x.name, x.columns.map((c) => c.name)]));
      expect(names).toEqual({ users: ['id'], orders: [], everything: ['email'] });
    });

    it('removes a column that is missing from the save (undo depends on it)', async () => {
      const { schema, id, body } = await createShop(user);
      const tables = body.tables.map((x) => (x.id === id.users ? { ...x, columns: x.columns.slice(0, 1) } : x));
      const saved = (await user.put(`/schemas/${schema.id}`, { ...body, tables }).expect(200)).body.data as Schema;
      expect(saved.tables.find((x) => x.id === id.users)!.columns).toHaveLength(1);
    });

    it('can empty the schema', async () => {
      const { schema } = await createShop(user);
      const saved = (await user.put(`/schemas/${schema.id}`, { name: 'shop', tables: [], relationships: [] }).expect(200)).body.data;
      expect(saved).toMatchObject({ tables: [], relationships: [] });
    });

    it("refuses IDs from another schema and leaves both untouched", async () => {
      const victim = await createShop(await t.newUser());
      const mine = await createShop(user);
      const fresh = shopDesign().body;
      const theirs = victim.body.tables.find((x) => x.id === victim.id.users)!;
      const attempts = [
        { ...fresh, tables: [...fresh.tables, { ...theirs, name: 'stolen', columns: [] }] },
        { ...fresh, tables: [{ id: randomUUID(), name: 't', displayName: 't', columns: [{ id: victim.id.email, name: 'stolen' }] }], relationships: [] },
        { ...fresh, relationships: [{ ...fresh.relationships[0], id: victim.id.relationship }] },
      ];
      for (const body of attempts) await user.put(`/schemas/${mine.schema.id}`, body).expect(400);
      expect(await load(mine.schema.id)).toEqual(mine.schema);
    });

    it('refuses a relationship to a table that is not in the save', async () => {
      const { schema, id, body } = await createShop(user);
      const tables = body.tables.filter((x) => x.id !== id.users);
      await user.put(`/schemas/${schema.id}`, { ...body, tables }).expect(400);
      expect(await load(schema.id)).toEqual(schema);
    });
  });

  describe('validation', () => {
    const validate = async (id: string) => (await user.post(`/schemas/${id}/validate`).expect(200)).body.data as ValidationResult;
    const codes = (r: ValidationResult) => r.issues.map((i) => i.code).sort();

    it('passes a sound schema and an empty one', async () => {
      const { schema } = await createShop(user);
      expect(await validate(schema.id)).toEqual({ valid: true, issues: [] });
      expect(await validate((await create()).id)).toEqual({ valid: true, issues: [] });
    });

    it('reports table problems', async () => {
      const { id } = await create();
      const table = (name: string, columns: object[]) => ({ id: randomUUID(), name, displayName: name, columns });
      const col = (name: string, isPrimaryKey = false) => ({ id: randomUUID(), name, isPrimaryKey });
      await user.put(`/schemas/${id}`, {
        name: 'shop',
        tables: [
          table('a', [col('id', true)]), table('a', [col('id', true)]), table('b', []), table('c', [col('x')]),
          table('d', [col('x', true), col('y', true)]), table('e', [col('id', true), col('x'), col('x')]),
        ],
        relationships: [],
      }).expect(200);
      const result = await validate(id);
      expect(result.valid).toBe(false);
      expect(codes(result)).toEqual(['COMPOSITE_PK', 'DUPLICATE_COLUMN', 'DUPLICATE_TABLE_NAME', 'EMPTY_TABLE', 'MISSING_PK']);
    });

    it('reports relationship problems', async () => {
      const { schema, id, body } = await createShop(user);
      const relationship = { ...body.relationships[0], targetColumnId: id.email, relationshipType: 'ONE_TO_ONE', minCardinality: 2, maxCardinality: -1 };
      const back = {
        id: randomUUID(), sourceTableId: id.users, sourceColumnId: id.userId, targetTableId: id.orders, targetColumnId: id.orderId,
      };
      await user.put(`/schemas/${schema.id}`, { ...body, relationships: [relationship, back] }).expect(200);
      const result = await validate(schema.id);
      expect(codes(result)).toEqual([
        'CIRCULAR_DEPENDENCY', 'FK_NOT_PK', 'FK_TYPE_MISMATCH', 'INVALID_CARDINALITY', 'NEGATIVE_CARDINALITY', 'ONE_TO_ONE_CARDINALITY',
      ]);
    });
  });
});
