import { resolveUserHost } from './server-address';

const mode = { allowsLocalServers: false };
jest.mock('../../config/env', () => ({ get allowsLocalServers() { return mode.allowsLocalServers; } }));

describe('resolveUserHost', () => {
  afterEach(() => { mode.allowsLocalServers = false; });

  it.each(['localhost', '127.0.0.1', '10.0.0.5', '169.254.169.254'])('refuses %s outside development', async (host) => {
    await expect(resolveUserHost(host)).rejects.toThrow(/Refusing/);
  });

  it('reaches the developer\'s own databases in development', async () => {
    mode.allowsLocalServers = true;
    await expect(resolveUserHost('localhost')).resolves.toMatch(/^(127\.0\.0\.1|::1)$/);
    await expect(resolveUserHost('10.0.0.5')).resolves.toBe('10.0.0.5');
  });

  it('says when there is no such host', async () => {
    mode.allowsLocalServers = true;
    await expect(resolveUserHost('nowhere.invalid')).rejects.toThrow('Could not resolve host');
  });
});
