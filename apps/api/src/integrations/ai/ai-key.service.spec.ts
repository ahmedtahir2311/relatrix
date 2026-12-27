import { AiKeyService } from './ai-key.service';

describe('AiKeyService', () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const service = new AiKeyService();
  afterAll(() => fetch.mockRestore());
  const answer = (status: number) => fetch.mockResolvedValueOnce(new Response('{}', { status }));

  it.each([
    ['anthropic', 'https://api.anthropic.com/', { 'x-api-key': 'the-key' }],
    ['openai', 'https://api.openai.com/', { Authorization: 'Bearer the-key' }],
  ] as const)('asks %s itself, with the key', async (provider, host, headers) => {
    answer(200);
    await service.check(provider, 'the-key');
    const [url, init] = fetch.mock.lastCall!;
    expect(String(url).startsWith(host)).toBe(true);
    // A redirect would take the key elsewhere
    expect(init).toMatchObject({ headers, redirect: 'error' });
  });

  it.each([401, 403])('says a key is wrong on %s', async (status) => {
    answer(status);
    await expect(service.check('openai', 'k')).rejects.toThrow('OpenAI did not accept this key');
  });

  it('does not blame the key when the provider fails, and never repeats it', async () => {
    answer(500);
    await expect(service.check('anthropic', 'sk-secret')).rejects.toThrow('answered with an error (500)');
    fetch.mockRejectedValueOnce(new Error('connect failed sk-secret'));
    const err = await service.check('anthropic', 'sk-secret').catch((e: Error) => e);
    expect((err as Error).message).toContain('could not be reached');
    expect((err as Error).message).not.toContain('sk-secret');
  });
});
