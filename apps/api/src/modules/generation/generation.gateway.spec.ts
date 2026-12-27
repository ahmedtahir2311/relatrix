import type { Server, Socket } from 'socket.io';
import type { DrizzleService } from '../../database/drizzle.service';
import type { AccessTokenVerifier } from '../auth';
import { GenerationGateway } from './generation.gateway';

const JOB = '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f';

function setup(rows: unknown[] = [{ status: 'pending', rowsGenerated: 0, rowsEstimated: 4, errorInfo: null }]) {
  const verify = jest.fn().mockResolvedValue({ id: 'u1' });
  const select = jest.fn(() => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) }));
  const gateway = new GenerationGateway(
    { verify } as unknown as AccessTokenVerifier,
    { db: { select } } as unknown as DrizzleService,
  );
  const emit = jest.fn();
  const server = { use: jest.fn(), to: jest.fn(() => ({ emit })) };
  gateway.server = server as never;
  const socket = { data: { userId: 'u1' }, join: jest.fn(), leave: jest.fn(), emit: jest.fn() };
  return { gateway, verify, select, server, emit, socket: socket as unknown as Socket & typeof socket };
}

describe('GenerationGateway', () => {
  describe('connecting', () => {
    async function connect(handshake: object, verifyError?: Error) {
      const { gateway, server, verify } = setup();
      if (verifyError) verify.mockRejectedValue(verifyError);
      gateway.afterInit({} as Server);
      const socket = { handshake, data: {} as Record<string, unknown> };
      const next = jest.fn();
      await server.use.mock.calls[0][0](socket, next);
      return { error: next.mock.calls[0][0] as Error | undefined, socket, verify };
    }

    it('accepts a valid token and remembers the user', async () => {
      const { error, socket } = await connect({ auth: { token: 'good' } });
      expect(error).toBeUndefined();
      expect(socket.data.userId).toBe('u1');
    });

    it.each([[{}], [{ auth: {} }], [{ auth: { token: '' } }], [{ auth: { token: 42 } }]])('refuses %j', async (handshake) => {
      const { error, verify } = await connect(handshake);
      expect(error?.message).toBe('No authentication token provided');
      expect(verify).not.toHaveBeenCalled();
    });

    it('ignores a token in the query string', async () => {
      const { error } = await connect({ auth: {}, query: { token: 'good' } });
      expect(error).toBeInstanceOf(Error);
    });

    it('refuses a bad token without saying why', async () => {
      const { error, socket } = await connect({ auth: { token: 'bad' } }, new Error('Token has been revoked'));
      expect(error?.message).toBe('Invalid or expired token');
      expect(socket.data.userId).toBeUndefined();
    });
  });

  it('subscribes the owner to the job room', async () => {
    const { gateway, socket } = setup();
    await expect(gateway.handleSubscribe(socket, JOB)).resolves.toEqual({ event: 'subscribed', data: { jobId: JOB } });
    expect(socket.join).toHaveBeenCalledWith(`job:${JOB}`);
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 'running', rowsGenerated: 2 }, ['progress', { jobId: JOB, stage: 'generating', totalRowsGenerated: 2, totalRowsEstimated: 4, percentComplete: 45 }]],
    [{ status: 'completed', rowsGenerated: 4 }, ['completed', { jobId: JOB, rowsGenerated: 4 }]],
    [{ status: 'failed', errorInfo: { code: 'E', message: 'boom' } }, ['failed', { jobId: JOB, error: 'boom' }]],
  ])('says where the job is by now, read after joining: %j', async (now, event) => {
    const { gateway, socket, select } = setup([{ rowsGenerated: 0, rowsEstimated: 4, errorInfo: null, ...now }]);
    await gateway.handleSubscribe(socket, JOB);
    expect(socket.emit.mock.calls).toEqual([event]);
    expect(socket.join.mock.invocationCallOrder[0]).toBeLessThan(select.mock.invocationCallOrder[1]);
  });

  it("refuses someone else's job", async () => {
    const { gateway, socket } = setup([]);
    await expect(gateway.handleSubscribe(socket, JOB)).resolves.toEqual({ event: 'error', data: { message: 'Job not found' } });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 5, 'x', { jobId: JOB }])('refuses the body %j before it reaches the database', async (body) => {
    const { gateway, socket, select } = setup();
    await expect(gateway.handleSubscribe(socket, body)).resolves.toMatchObject({ event: 'error' });
    expect(select).not.toHaveBeenCalled();
    gateway.handleUnsubscribe(socket, body);
    expect(socket.leave).not.toHaveBeenCalled();
  });

  it('unsubscribes', () => {
    const { gateway, socket } = setup();
    gateway.handleUnsubscribe(socket, JOB);
    expect(socket.leave).toHaveBeenCalledWith(`job:${JOB}`);
  });

  it('sends events only to the job room', () => {
    const { gateway, server, emit } = setup();
    const progress = { stage: 'generating', totalRowsGenerated: 1, totalRowsEstimated: 2, percentComplete: 45 } as const;
    gateway.emitProgress(JOB, progress);
    gateway.emitCompleted(JOB, { rowsGenerated: 2 });
    gateway.emitFailed(JOB, 'boom');
    expect(server.to.mock.calls).toEqual([[`job:${JOB}`], [`job:${JOB}`], [`job:${JOB}`]]);
    expect(emit.mock.calls).toEqual([
      ['progress', { jobId: JOB, ...progress }],
      ['completed', { jobId: JOB, rowsGenerated: 2 }],
      ['failed', { jobId: JOB, error: 'boom' }],
    ]);
  });
});
