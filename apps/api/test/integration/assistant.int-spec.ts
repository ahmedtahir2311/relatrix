import type { SchemaDraft, SchemaSuggestions } from '@relatrix/contracts';
import { startApp, type TestApp, type TestUser } from './support/app';

const KEY = 'sk-test-0123456789-abcdefgh-WXYZ';
const col = (name: string, dataType: string, extra: object = {}) => ({
  name, dataType, isPrimaryKey: false, isRequired: true, isUnique: false, defaultValue: null, values: null, provider: null, references: null, ...extra,
});
const id = col('id', 'SERIAL', { isPrimaryKey: true });
const member = { table: 'members', column: 'id', minChildren: 0, maxChildren: 4, onDelete: 'CASCADE' };
const GYM = {
  name: 'City Gym',
  description: 'Members and what they book.',
  tables: [
    { name: 'members', columns: [id, col('full_name', 'VARCHAR'), col('goal', 'VARCHAR')] },
    { name: 'bookings', columns: [id, col('member_id', 'INTEGER', { references: member }), col('state', 'VARCHAR', { values: ['booked', 'came', 'missed'] })] },
  ],
};
const NOTHING = { tables: [], columns: [], primaryKeys: [], relationships: [], unique: [], indexes: [], fakeData: [] };

describe('assistant', () => {
  let t: TestApp;
  let user: TestUser;
  const realFetch = globalThis.fetch;
  /** Stands in for OpenAI. */
  const ai = jest.fn();
  const answers = (value: object) =>
    ai.mockImplementation(async () => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }));
  const sent = () => JSON.parse(ai.mock.lastCall![1].body);

  beforeAll(async () => {
    t = await startApp();
    globalThis.fetch = ai;
  });
  beforeEach(async () => {
    ai.mockReset().mockImplementation(async () => new Response('{}'));
    user = await t.newUser();
    await user.put('/integrations/ai', { provider: 'openai', apiKey: KEY }).expect(200);
    ai.mockClear();
  });
  afterAll(async () => {
    globalThis.fetch = realFetch;
    await t.app.close();
  });

  const draft = async (): Promise<SchemaDraft> => (await user.post('/assistant/draft', { description: 'A gym with members and bookings' }).expect(200)).body.data;

  it('drafts tables that can be saved, checked and filled as they are', async () => {
    answers(GYM);
    const result = await draft();
    expect(result).toMatchObject({ provider: 'openai', name: 'city_gym', description: 'Members and what they book.', notes: [] });
    expect(ai.mock.lastCall![1].headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(sent().input[1]).toEqual({ role: 'user', content: 'A gym with members and bookings' });
    // Nothing is kept until the user says so
    expect((await user.get('/schemas').expect(200)).body.data).toEqual([]);

    const schema = (await user.post('/schemas', { name: result.name, description: result.description, design: result.design }).expect(201)).body.data;
    expect(schema.tables).toHaveLength(2);
    expect(schema.relationships).toHaveLength(1);
    expect((await user.post(`/schemas/${schema.id}/validate`).expect(200)).body.data).toEqual({ valid: true, issues: [] });
    const { body } = await user.post('/generation/start', { schemaId: schema.id, exportFormat: 'JSON', defaultRowCount: 20 }).expect(201);
    let job = body.data;
    while (['pending', 'running'].includes(job.status)) {
      await new Promise((r) => setTimeout(r, 100));
      job = (await user.get(`/generation/jobs/${job.id}`).expect(200)).body.data;
    }
    expect(job.status).toBe('completed');
  });

  it('suggests what is missing from a schema of the user', async () => {
    answers(GYM);
    const { design } = await draft();
    const schema = (await user.post('/schemas', { name: 'gym', design }).expect(201)).body.data;
    answers({ ...NOTHING,
      fakeData: [{ table: 'members', column: 'goal', values: ['strength', 'weight loss'], provider: null, reason: 'It would be random words.' }],
      unique: [{ table: 'nowhere', column: 'x', reason: '' }] });
    const result: SchemaSuggestions = (await user.post('/assistant/suggest', { schemaId: schema.id }).expect(200)).body.data;
    expect(result.suggestions).toEqual([{ id: '1', title: 'Fitting fake data for members.goal', reason: 'It would be random words.', change: { kind: 'fake_data', table: 'members', column: 'goal', provider: 'list:strength,weight loss' } }]);
    expect(JSON.parse(sent().input[1].content).tables).toHaveLength(2);
    // Suggesting changes nothing
    expect((await user.get(`/schemas/${schema.id}`).expect(200)).body.data).toEqual(schema);
  });

  it('asks for a key first, and never uses another user’s', async () => {
    const other = await t.newUser();
    const { body } = await other.post('/assistant/draft', { description: 'A gym with members' }).expect(400);
    expect(body.error).toMatchObject({ code: 'AI_NOT_CONNECTED' });
    expect(ai).not.toHaveBeenCalled();
  });

  it('calls no one for an empty schema, or a bad request', async () => {
    const schema = (await user.post('/schemas', { name: 'empty' }).expect(201)).body.data;
    await user.post('/assistant/suggest', { schemaId: schema.id }).expect(400);
    await user.post('/assistant/suggest', { schemaId: 'x' }).expect(400);
    await user.post('/assistant/draft', { description: 'x' }).expect(400);
    expect(ai).not.toHaveBeenCalled();
  });

  it('says so when nothing came out, or the key stopped working', async () => {
    answers({ ...GYM, tables: [] });
    expect((await user.post('/assistant/draft', { description: 'What is the weather?' }).expect(400)).body.error.message).toContain('No tables');
    ai.mockImplementation(async () => new Response(`bad key ${KEY}`, { status: 401 }));
    const { body } = await user.post('/assistant/draft', { description: 'A gym with members' }).expect(400);
    expect(body.error.message).toContain('Integrations');
    expect(JSON.stringify(body)).not.toContain(KEY);
  });
});
