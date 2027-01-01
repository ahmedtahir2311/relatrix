import { JwtService } from '@nestjs/jwt';
import { DrizzleService } from '../../src/database/drizzle.service';
import { PASSWORD, startApp, uniqueEmail, type TestApp } from './support/app';

const NEW_PASSWORD = 'a different password';

describe('auth', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await startApp();
  });
  afterAll(() => t.app.close());

  const signIn = (email: string, password = PASSWORD) => t.call('post', '/auth/sign-in', { body: { email, password } });
  const refresh = (refreshToken: string) => t.call('post', '/auth/refresh', { body: { refreshToken } });

  it('signs up, and the session works', async () => {
    const user = await t.newUser();
    expect(user.session.user).toMatchObject({ email: user.email, name: 'Test User', avatarUrl: null });
    expect(JSON.stringify(user.session)).not.toMatch(/passwordHash|tokenVersion/);
    expect(user.session.user).toMatchObject({ mustConfirmEmail: true, pendingEmail: null });
    const { updatedAt: _at, ...me } = (await user.get('/auth/me').expect(200)).body.data;
    expect(user.session.user).toMatchObject({ ...me, mustConfirmEmail: true });
    expect(me.mustConfirmEmail).toBe(false);
  });

  it.each([
    ['email', { email: 'nope', name: 'Ada', password: PASSWORD }],
    ['name', { email: 'a@example.com', name: 'A', password: PASSWORD }],
    ['password', { email: 'a@example.com', name: 'Ada', password: 'short' }],
  ])('refuses sign-up with a bad %s', async (field, body) => {
    const res = await t.call('post', '/auth/sign-up', { body }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.error.details)).toEqual([field]);
  });

  it('treats emails as case-insensitive when signing up and in', async () => {
    const { email } = await t.newUser();
    await t.call('post', '/auth/sign-up', { body: { email: email.toUpperCase(), name: 'Copy', password: PASSWORD } }).expect(409);
    await signIn(email.toUpperCase()).expect(200);
  });

  it('refuses a wrong password and an unknown email alike', async () => {
    const { email } = await t.newUser();
    const wrong = await signIn(email, 'nope').expect(401);
    const unknown = await signIn(uniqueEmail()).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('sign-out ends the access token and its refresh token, but no other session', async () => {
    const user = await t.newUser();
    const other = (await signIn(user.email).expect(200)).body.data;
    await user.post('/auth/sign-out').expect(200);
    await user.get('/auth/me').expect(401);
    await refresh(user.session.refreshToken).expect(401);
    await t.call('get', '/auth/me', { token: other.token }).expect(200);
  });

  // The answer can get lost, and two tabs can ask at once: neither may sign anyone out
  it('a used refresh token can be sent again', async () => {
    const { session } = await t.newUser();
    const both = await Promise.all([refresh(session.refreshToken), refresh(session.refreshToken)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    for (const { body } of both) await t.call('get', '/auth/me', { token: body.data.token }).expect(200);
  });

  it('... until the one that follows it is used, or signed out', async () => {
    const [a, b] = [(await t.newUser()).session, (await t.newUser()).session];
    await refresh((await refresh(a.refreshToken).expect(200)).body.data.refreshToken).expect(200);
    await refresh(a.refreshToken).expect(401);

    const next = (await refresh(b.refreshToken).expect(200)).body.data;
    await t.call('post', '/auth/sign-out', { token: next.token }).expect(200);
    await refresh(b.refreshToken).expect(401);
  });

  it('refuses an expired access token, and an access token used to refresh', async () => {
    const { session } = await t.newUser();
    const jwt = t.app.get(JwtService, { strict: false });
    const { iat: _iat, exp: _exp, ...claims } = jwt.decode(session.token);
    await t.call('get', '/auth/me', { token: jwt.sign(claims, { expiresIn: -10 }) }).expect(401);
    await refresh(session.token).expect(401);
  });

  it('refuses an unsigned token', async () => {
    const { session } = await t.newUser();
    const header = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
    await t.call('get', '/auth/me', { token: `${header}.${session.token.split('.')[1]}.` }).expect(401);
  });

  it('refuses the session of a deleted user', async () => {
    const user = await t.newUser();
    await t.app.get(DrizzleService).db.execute(`DELETE FROM users WHERE id = '${user.session.user.id}'`);
    await user.get('/auth/me').expect(401);
    await refresh(user.session.refreshToken).expect(401);
  });

  describe('profile', () => {
    it('updates what was sent', async () => {
      const user = await t.newUser();
      const avatarUrl = 'https://cdn.example.com/a.png';
      await user.patch('/auth/me', { name: 'Ada Lovelace', avatarUrl }).expect(200);
      await user.patch('/auth/me', { avatarUrl: null }).expect(200);
      expect((await user.get('/auth/me')).body.data).toMatchObject({ name: 'Ada Lovelace', avatarUrl: null, email: user.email });
    });

    it.each([{}, { avatarUrl: 'javascript:alert(1)' }, { email: 'nope' }, { currentPassword: PASSWORD }])('refuses %j', async (body) => {
      await (await t.newUser()).patch('/auth/me', body).expect(400);
    });

    it("refuses another user's email", async () => {
      const [a, b] = [await t.newUser(), await t.newUser()];
      await a.patch('/auth/me', { email: b.email, currentPassword: PASSWORD }).expect(409);
    });

    it('can still sign in after changing to an email with capitals', async () => {
      const user = await t.newUser();
      const email = `Ada.${uniqueEmail()}`;
      await user.patch('/auth/me', { email, currentPassword: PASSWORD }).expect(200);
      await t.confirm(email.toLowerCase()).expect(200);
      await signIn(email).expect(200);
    });
  });

  describe('confirming an email', () => {
    it('keeps a new account from reaching outside until the link was opened', async () => {
      const user = await t.newUser({ confirmed: false });
      const recipe = { recipe: {} };
      for (const [method, path, body] of [
        ['post', '/connections', {}], ['post', '/connections/probe', {}], ['post', '/recipes', recipe], ['post', '/access-keys', {}],
        ['put', '/integrations/ai', {}], ['put', '/integrations/sandbox', {}], ['put', '/integrations/email', {}], ['put', '/integrations/errors', {}],
      ] as const) {
        const res = await user[method](path, body);
        expect([path, res.status, res.body.error.code]).toEqual([path, 403, 'EMAIL_NOT_CONFIRMED']);
      }
      // Designing works
      await user.post('/schemas', { name: 'mine' }).expect(201);

      await t.confirm(user.email).expect(200);
      // Past the guard: now it is the empty body that is refused
      await user.post('/connections', {}).expect(400);
      // Opening it twice does no harm
      await t.confirm(user.email).expect(200);
    });

    it('sends it again, and refuses tokens that are made up or for something else', async () => {
      const user = await t.newUser({ confirmed: false });
      const sent = t.email.sendConfirmation.mock.calls.length;
      await user.post('/auth/confirm-email/resend').expect(200);
      expect(t.email.sendConfirmation.mock.calls.slice(sent).map(([to]) => to)).toEqual([user.email]);
      for (const token of ['made-up', user.session.token, user.session.refreshToken]) {
        await t.call('post', '/auth/confirm-email', { body: { token } }).expect(400);
      }
      // Nor does the link open a session
      await t.call('get', '/auth/me', { token: t.confirmToken(user.email) }).expect(401);
      await refresh(t.confirmToken(user.email)).expect(401);
      expect((await user.get('/auth/me')).body.data.mustConfirmEmail).toBe(true);
    });

    it('changes an address once the new one is confirmed', async () => {
      const user = await t.newUser();
      const next = uniqueEmail();
      const { body } = await user.patch('/auth/me', { email: next, currentPassword: PASSWORD }).expect(200);
      expect(body.data).toMatchObject({ email: user.email, pendingEmail: next, mustConfirmEmail: false });
      await signIn(next).expect(401);
      await t.confirm(next).expect(200);
      expect((await user.get('/auth/me')).body.data).toMatchObject({ email: next, pendingEmail: null });
      await signIn(next).expect(200);
      await signIn(user.email).expect(401);
      // The link for the old address is worth nothing now
      await t.confirm(user.email).expect(400);
    });

    it('needs the password for it', async () => {
      const user = await t.newUser();
      const next = uniqueEmail();
      await user.patch('/auth/me', { email: next }).expect(400);
      await user.patch('/auth/me', { email: next, currentPassword: 'nope' }).expect(400);
      expect((await user.get('/auth/me')).body.data).toMatchObject({ email: user.email, pendingEmail: null });
    });

    it('takes a change back, and gives an address to whoever confirms it first', async () => {
      const [a, b] = [await t.newUser(), await t.newUser()];
      const [dropped, wanted] = [uniqueEmail(), uniqueEmail()];
      await a.patch('/auth/me', { email: dropped, currentPassword: PASSWORD }).expect(200);
      await a.patch('/auth/me', { email: a.email }).expect(200);
      await t.confirm(dropped).expect(400);

      await a.patch('/auth/me', { email: wanted, currentPassword: PASSWORD }).expect(200);
      const first = t.confirmToken(wanted);
      await b.patch('/auth/me', { email: wanted, currentPassword: PASSWORD }).expect(200);
      await t.confirm(wanted).expect(200);
      await t.call('post', '/auth/confirm-email', { body: { token: first } }).expect(409);
      expect((await a.get('/auth/me')).body.data.email).toBe(a.email);
    });
  });

  describe('changing the password', () => {
    it('ends every session but returns a new one', async () => {
      const user = await t.newUser();
      const other = (await signIn(user.email)).body.data;
      const { body } = await user
        .post('/auth/change-password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
        .expect(200);
      for (const old of [user.session, other]) {
        await t.call('get', '/auth/me', { token: old.token }).expect(401);
        await refresh(old.refreshToken).expect(401);
      }
      await t.call('get', '/auth/me', { token: body.data.token }).expect(200);
      await signIn(user.email).expect(401);
      await signIn(user.email, NEW_PASSWORD).expect(200);
    });

    it('needs the current password and a different new one', async () => {
      const user = await t.newUser();
      await user.post('/auth/change-password', { currentPassword: 'nope', newPassword: NEW_PASSWORD }).expect(401);
      await user.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: PASSWORD }).expect(400);
      await user.get('/auth/me').expect(200);
    });
  });

  describe('forgotten password', () => {
    const forgot = async (email: string) => {
      const { calls } = t.email.sendPasswordReset.mock;
      const before = calls.length;
      const res = await t.call('post', '/auth/forgot-password', { body: { email } }).expect(200);
      // The email goes out after the answer, and for some addresses never does
      for (let i = 0; i < 20 && calls.length === before; i++) await new Promise((r) => setTimeout(r, 50));
      return res;
    };
    const reset = (token: string, newPassword = NEW_PASSWORD) =>
      t.call('post', '/auth/reset-password', { body: { token, newPassword } });
    const lastToken = () => t.email.sendPasswordReset.mock.calls.at(-1)![1] as string;

    it('answers the same whether or not the account exists', async () => {
      const { email } = await t.newUser();
      t.email.sendPasswordReset.mockClear();
      expect((await forgot(uniqueEmail())).body).toEqual((await forgot(email)).body);
      expect(t.email.sendPasswordReset).toHaveBeenCalledTimes(1);
    });

    it('resets the password once and ends open sessions', async () => {
      const user = await t.newUser();
      await forgot(user.email);
      await reset(lastToken()).expect(200);
      await user.get('/auth/me').expect(401);
      await signIn(user.email, NEW_PASSWORD).expect(200);
      await reset(lastToken()).expect(400);
    });

    it('lets one of two parallel resets through', async () => {
      const user = await t.newUser();
      await forgot(user.email);
      const both = await Promise.all([reset(lastToken()), reset(lastToken())]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
    });

    it('refuses a made-up, replaced or expired token', async () => {
      const user = await t.newUser();
      await reset('made-up').expect(400);
      await forgot(user.email);
      const replaced = lastToken();
      await forgot(user.email);
      await reset(replaced).expect(400);
      await t.app.get(DrizzleService).db.execute(
        `UPDATE password_reset_tokens SET expires_at = now() - interval '1 second' WHERE user_id = '${user.session.user.id}'`,
      );
      await reset(lastToken()).expect(400);
      await signIn(user.email).expect(200);
    });
  });
});
