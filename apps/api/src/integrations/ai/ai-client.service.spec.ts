import { HttpException } from '@nestjs/common';
import { z } from 'zod';
import { AiClientService } from './ai-client.service';

const KEY = 'sk-secret-key';
const question = { instructions: 'Name a colour.', input: 'of the sky', answer: z.object({ colour: z.string() }) };

/** An answer from Claude, as the stream its SDK reads. */
function claude(text: string, stopReason = 'end_turn'): Response {
  const usage = { input_tokens: 1, output_tokens: 1 };
  const events = [
    { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude', content: [], stop_reason: null, stop_sequence: null, usage } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stopReason, stop_sequence: null }, usage },
    { type: 'message_stop' },
  ];
  return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
}
const gpt = (content: object[], status = 'completed'): Response => Response.json({ status, output: [{ type: 'reasoning' }, { type: 'message', content }] });

describe('AiClientService', () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const service = new AiClientService();
  const ask = (provider: 'anthropic' | 'openai') => service.ask({ provider, key: KEY }, question);
  const failure = async (provider: 'anthropic' | 'openai'): Promise<HttpException> => {
    const err = await ask(provider).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    return err as HttpException;
  };
  const sent = () => {
    const [url, init] = fetch.mock.lastCall!;
    return { url: String(url), init: init!, headers: new Headers(init!.headers), body: JSON.parse(String(init!.body)) };
  };
  beforeEach(() => fetch.mockReset());
  afterAll(() => fetch.mockRestore());

  it('asks Claude, holding it to the shape', async () => {
    fetch.mockResolvedValueOnce(claude('{"colour":"blue"}'));
    await expect(ask('anthropic')).resolves.toEqual({ colour: 'blue' });
    const { url, init, headers, body } = sent();
    expect(new URL(url).origin).toBe('https://api.anthropic.com');
    expect(init.redirect).toBe('error');
    expect(headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(body).toMatchObject({
      model: 'claude-opus-5-6', stream: true, fallbacks: 'default', system: 'Name a colour.', messages: [{ role: 'user', content: 'of the sky' }],
      output_config: { format: { type: 'json_schema', schema: { required: ['colour'], additionalProperties: false } } },
    });
  });

  it('never uses a key or an address from the server’s own environment', async () => {
    const before = { ...process.env };
    Object.assign(process.env, { ANTHROPIC_BASE_URL: 'https://elsewhere.example', ANTHROPIC_AUTH_TOKEN: 'server-token', ANTHROPIC_API_KEY: 'server-key' });
    try {
      fetch.mockResolvedValueOnce(claude('{"colour":"blue"}'));
      await ask('anthropic');
    } finally {
      process.env = before;
    }
    const { url, headers } = sent();
    expect(url).toContain('https://api.anthropic.com/');
    expect([headers.get('x-api-key'), headers.get('authorization')]).toEqual([null, `Bearer ${KEY}`]);
  });

  it('asks OpenAI, and has it keep nothing', async () => {
    fetch.mockResolvedValueOnce(gpt([{ type: 'output_text', text: '{"colour":"blue"}' }]));
    await expect(ask('openai')).resolves.toEqual({ colour: 'blue' });
    const { url, init, headers, body } = sent();
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(init.redirect).toBe('error');
    expect(headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(body).toMatchObject({ store: false, text: { format: { type: 'json_schema', strict: true, schema: { required: ['colour'], additionalProperties: false } } } });
    expect(body.text.format.schema).not.toHaveProperty('$schema');
  });

  it.each([
    ['a refusal', 'anthropic', () => claude('', 'refusal'), 400, 'declined'],
    ['an answer cut short', 'anthropic', () => claude('{"col', 'max_tokens'), 400, 'too long'],
    ['a shape it never reached', 'anthropic', () => claude('{}', 'schema_enforcement_failed'), 502, 'can’t be used'],
    ['the wrong shape', 'anthropic', () => claude('{"color":1}'), 502, 'can’t be used'],
    ['something that isn’t JSON', 'openai', () => gpt([{ type: 'output_text', text: 'Blue!' }]), 502, 'can’t be used'],
    ['a refusal', 'openai', () => gpt([{ type: 'refusal', refusal: 'no' }]), 400, 'declined'],
    ['an answer cut short', 'openai', () => gpt([], 'incomplete'), 400, 'too long'],
    ['an unknown reply', 'openai', () => Response.json({ hello: 1 }), 502, 'can’t be used'],
  ] as const)('explains %s from %s', async (_, provider, reply, status, words) => {
    fetch.mockResolvedValueOnce(reply());
    const err = await failure(provider);
    expect(err.getStatus()).toBe(status);
    expect(err.message).toContain(words);
  });

  it.each([[401, 400, 'no longer accepts'], [403, 400, 'may not use the model'], [429, 429, 'limit'], [400, 502, 'did not take'], [500, 502, 'error (500)']])(
    'puts a %i into words, without the provider’s own', async (status, ours, words) => {
      for (const provider of ['anthropic', 'openai'] as const) {
        // Told not to retry, or the test would wait for it
        fetch.mockImplementation(async () => Response.json({ error: { message: `bad ${KEY}` } }, { status, headers: { 'x-should-retry': 'false' } }));
        const err = await failure(provider);
        expect(err.getStatus()).toBe(ours);
        expect(err.message).toContain(words);
        expect(JSON.stringify(err.getResponse())).not.toContain(KEY);
      }
    });

  it('says so when the service can’t be reached', async () => {
    fetch.mockRejectedValue(new Error(`connect failed ${KEY}`));
    for (const provider of ['anthropic', 'openai'] as const) {
      const err = await failure(provider);
      expect(err.message).toContain('could not be reached');
      expect(err.message).not.toContain(KEY);
    }
  });
});
