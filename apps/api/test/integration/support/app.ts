import type { NestExpressApplication } from '@nestjs/platform-express';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Test } from '@nestjs/testing';
import type { AuthSession } from '@relatrix/contracts';
import request from 'supertest';
import { AppModule } from '../../../src/app.module';
import { GlobalExceptionFilter } from '../../../src/common/filters/global-exception.filter';
import { TransformInterceptor } from '../../../src/common/interceptors/transform.interceptor';
import { EmailService } from '../../../src/integrations/email/email.service';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export const MISSING_ID = '3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f';
export const PASSWORD = 'correct horse battery';

let counter = 0;
// Redis remembers the callers of the last run for a minute
const firstIp = Math.floor(Math.random() * 2 ** 24);
/** Rate limits are per IP, so each caller gets its own. */
export const nextIp = () => {
  const n = (firstIp + ++counter) % 2 ** 24;
  return `10.${n >> 16}.${(n >> 8) & 255}.${n & 255}`;
};
export const uniqueEmail = () => `user${++counter}.${Date.now()}@example.com`;

/** The app as main.ts sets it up, with outgoing email captured. */
export async function startApp() {
  const email = { canSend: true, sendConfirmation: jest.fn(), sendPasswordReset: jest.fn(), sendTest: jest.fn() };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EmailService)
    .useValue(email)
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  app.useWebSocketAdapter(new IoAdapter(app));
  app.set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());
  await app.listen(0, '127.0.0.1');

  const call = (method: Method, path: string, options: { token?: string; ip?: string; body?: object } = {}) => {
    const req = request(app.getHttpServer())[method](`/api${path}`).set('X-Forwarded-For', options.ip ?? nextIp());
    if (options.token) void req.set('Authorization', `Bearer ${options.token}`);
    return options.body ? req.send(options.body) : req;
  };

  /** The token of the last confirmation email to an address. */
  const confirmToken = (address: string): string => email.sendConfirmation.mock.calls.filter(([to]: string[]) => to === address).at(-1)![1];
  const confirm = (address: string) => call('post', '/auth/confirm-email', { body: { token: confirmToken(address) } });

  /** Signs up a new user, who confirms their email, and returns calls made as them. */
  async function newUser({ confirmed = true } = {}) {
    const address = uniqueEmail();
    const res = await call('post', '/auth/sign-up', { body: { email: address, name: 'Test User', password: PASSWORD } }).expect(201);
    const session = res.body.data as AuthSession;
    if (confirmed) await confirm(address).expect(200);
    const as = (method: Method) => (path: string, body?: object) => call(method, path, { token: session.token, body });
    return {
      session,
      email: address,
      password: PASSWORD,
      get: as('get'),
      post: as('post'),
      put: as('put'),
      patch: as('patch'),
      delete: as('delete'),
    };
  }

  return { app, call, newUser, email, confirm, confirmToken };
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;
export type TestUser = Awaited<ReturnType<TestApp['newUser']>>;
