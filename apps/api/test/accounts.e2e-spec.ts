import { Logger } from '@nestjs/common';
import type { NestNodeApplication } from '@nestjs/platform-node';
import {
  AccountExport,
  Observation,
  ObservationsResponse,
  PremiumUrlsResponse,
} from '@meteojoy/contracts';
import { eq } from 'drizzle-orm';
import request, { type Test } from 'supertest';
import { inject, vi } from 'vitest';
import { account, session, user, verification } from '../src/accounts/accounts.schema.js';
import { AccountsService } from '../src/accounts/accounts.service.js';
import { createAuth } from '../src/accounts/auth.js';
import { connect } from '../src/db/database.js';
import { subscription } from '../src/premium/premium.schema.js';
import { createApp } from './app.js';

const databaseUrl = inject('databaseUrl');
const WEB_URL = 'https://meteojoy.test';
const ACCOUNTS = {
  AUTH_SECRET: 'test-secret-that-is-long-enough-0123456789',
  WEB_URL,
  GOOGLE_CLIENT_ID: 'client',
  GOOGLE_CLIENT_SECRET: 'secret',
};
const PREMIUM = {
  PREMIUM_BUCKET_URL: 'https://r2.test/data',
  PREMIUM_ACCESS_KEY_ID: 'reader',
  PREMIUM_SECRET_ACCESS_KEY: 'premium-secret',
};
const PREMIUM_FILE = 'premium/runs/2026123100/hiking/day/2027-01-06.pmtiles';
const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const OBSERVATION = {
  activity: 'hiking',
  lat: 47.87264,
  lon: 20.00798,
  place: 'Kékes',
  start: at(-6),
  end: at(-2),
  rating: 72,
  phenomena: ['sun', 'wind'],
  note: 'Jó idő volt',
};

describe.skipIf(!databaseUrl)('accounts', () => {
  let app: NestNodeApplication;
  let codes: ReturnType<typeof vi.spyOn>;

  const api = () => request(app.getHttpServer());
  const post = (path: string, body: object, cookie = ''): Test =>
    api().post(`/api/${path}`).set({ origin: WEB_URL, cookie }).send(body);
  /** A fejlesztői naplóba írt utolsó kód. */
  const lastCode = () => /: (\d{6})$/.exec(String(codes.mock.calls.at(-1)?.[0]))?.[1] ?? '';

  /** Belép kóddal; az új cím fiókot is kap. A munkamenet sütijét adja vissza. */
  async function signIn(email: string): Promise<string> {
    await post('auth/email-otp/send-verification-otp', { email, type: 'sign-in' }).expect(200);
    const res = await post('auth/sign-in/email-otp', { email, otp: lastCode() }).expect(200);
    const cookies = res.get('Set-Cookie') ?? [];
    expect(cookies.join()).toMatch(/__Secure-.*HttpOnly.*SameSite=Lax/i);
    return cookies.map((c) => c.split(';')[0]).join('; ');
  }

  describe('without the settings', () => {
    beforeAll(async () => {
      app = await createApp(databaseUrl);
    });
    afterAll(() => app.close());

    it('offers no sign-in and keeps the endpoints closed', async () => {
      const methods = await api().get('/api/account/methods').expect(200);
      expect(methods.body).toEqual({ methods: [], premium: false });
      await api().get('/api/auth/get-session').expect(404);
      await api().get('/api/observations').expect(401);
    });
  });

  describe('with the settings', () => {
    beforeAll(async () => {
      codes = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
      app = await createApp(databaseUrl, { ...ACCOUNTS, ...PREMIUM });
    });
    afterAll(async () => {
      await app.close();
      vi.restoreAllMocks();
    });

    it('offers the sign-in methods that are set up', async () => {
      const res = await api().get('/api/account/methods').expect(200);
      expect(res.body).toEqual({ methods: ['google', 'email'], premium: true });
      expect(res.get('Access-Control-Allow-Origin')).toBe('*');
    });

    it('sends Google sign-in back to the web address', async () => {
      // ahogy a web küldi: a térkép állapotával, kódolva
      const callbackURL = '/observe?a=hiking&d=2026-12-09T12%3A00%3A00Z&p=47.873%2C20.008';
      const res = await post('auth/sign-in/social', { provider: 'google', callbackURL }).expect(
        200,
      );
      const url = new URL(res.body.url as string);
      expect(url.host).toBe('accounts.google.com');
      expect(url.searchParams.get('redirect_uri')).toBe(`${WEB_URL}/api/auth/callback/google`);
    });

    it('does not keep the tokens of the Google account', async () => {
      const db = await connect(databaseUrl);
      try {
        const { auth } = createAuth(db, ACCOUNTS)!;
        const { internalAdapter } = await auth.$context;
        await db.insert(user).values({ id: 'google-user', email: 'g@example.com', name: 'G' });
        const token = { accessToken: 'a', refreshToken: 'r', idToken: 'i' };
        const link = { userId: 'google-user', providerId: 'google', accountId: '1' };
        const { id } = await internalAdapter.createAccount({ ...link, ...token });
        await internalAdapter.updateAccount(id, token);
        const rows = await db.select().from(account);
        expect(rows).toMatchObject([{ accessToken: null, refreshToken: null, idToken: null }]);
      } finally {
        await db.$client.end();
      }
    });

    it('says so when the email with the code cannot be sent', async () => {
      const db = await connect(databaseUrl);
      const mail = vi.spyOn(globalThis, 'fetch');
      try {
        const { auth } = createAuth(db, {
          ...ACCOUNTS,
          RESEND_API_KEY: 'key',
          MAIL_FROM: 'a@b.c',
        })!;
        const send = async () => {
          const response = await auth.handler(
            new Request(`${WEB_URL}/api/auth/email-otp/send-verification-otp`, {
              method: 'POST',
              headers: { origin: WEB_URL, 'content-type': 'application/json' },
              body: JSON.stringify({ email: 'unsent@example.com', type: 'sign-in' }),
            }),
          );
          return response.status;
        };
        mail.mockResolvedValueOnce(new Response('', { status: 429 }));
        expect(await send()).toBe(503);
        mail.mockRejectedValueOnce(new Error('timeout'));
        expect(await send()).toBe(503);
        mail.mockResolvedValueOnce(new Response('{}'));
        expect(await send()).toBe(200);
      } finally {
        mail.mockRestore();
        await db.$client.end();
      }
    });

    it('has no code endpoints in production without an email provider', async () => {
      const db = await connect(databaseUrl);
      try {
        const { auth, methods } = createAuth(db, { ...ACCOUNTS, NODE_ENV: 'production' })!;
        expect(methods).toEqual(['google']);
        const email = 'nocode@example.com';
        const call = async (path: string, body: object) => {
          const headers = { origin: WEB_URL, 'content-type': 'application/json' };
          const init = { method: 'POST', headers, body: JSON.stringify(body) };
          return (await auth.handler(new Request(`${WEB_URL}/api/auth/${path}`, init))).status;
        };
        expect(await call('email-otp/send-verification-otp', { email, type: 'sign-in' })).toBe(404);
        expect(await call('sign-in/email-otp', { email, otp: '123456' })).toBe(404);
        const stored = eq(verification.identifier, `sign-in-otp-${email}`);
        expect(await db.$count(verification, stored)).toBe(0);
      } finally {
        await db.$client.end();
      }
    });

    it('forgets expired sessions', async () => {
      const cookie = await signIn('expired@example.com');
      const db = await connect(databaseUrl);
      try {
        await db.update(session).set({ expiresAt: new Date(0) });
        await app.get(AccountsService).forgetExpired();
        expect(await db.$count(session)).toBe(0);
        await api().get('/api/observations').set({ cookie }).expect(401);
      } finally {
        await db.$client.end();
      }
    });

    it('signs in with the emailed code only, and refuses it after three wrong tries', async () => {
      const email = 'guess@example.com';
      await post('auth/email-otp/send-verification-otp', { email, type: 'sign-in' }).expect(200);
      const wrong = lastCode() === '000000' ? '111111' : '000000';
      for (let i = 0; i < 3; i++) {
        const res = await post('auth/sign-in/email-otp', { email, otp: wrong });
        expect(res.status).toBeGreaterThanOrEqual(400);
      }
      const late = await post('auth/sign-in/email-otp', { email, otp: lastCode() });
      expect(late.status).toBeGreaterThanOrEqual(400);
    });

    it('sends no password reset code, because there are no passwords', async () => {
      const email = 'nopassword@example.com';
      await signIn(email);
      codes.mockClear();
      await post('auth/email-otp/request-password-reset', { email });
      expect(codes).not.toHaveBeenCalled();
      const signUp = await post('auth/sign-up/email', {
        email: 'x@example.com',
        password: 'long-password',
        name: 'X',
      });
      expect(signUp.status).toBeGreaterThanOrEqual(400);
    });

    it('refuses account changes from another website', async () => {
      const cookie = await signIn('csrf@example.com');
      const evil = { origin: 'https://evil.test', cookie };
      await api().post('/api/auth/delete-user').set(evil).send({}).expect(403);
    });

    it('stores observations for their owner only', async () => {
      const [anna, bela] = [await signIn('anna@example.com'), await signIn('bela@example.com')];
      await post('observations', OBSERVATION).expect(401);
      const created = await post('observations', OBSERVATION, anna).expect(201);
      const saved = Observation.parse(created.body);
      expect(saved).toMatchObject({ ...OBSERVATION, lat: 47.873, lon: 20.008 });

      const list = async (cookie: string) =>
        ObservationsResponse.parse(
          (await api().get('/api/observations').set({ cookie }).expect(200)).body,
        ).observations;
      expect(await list(anna)).toEqual([saved]);
      expect(await list(bela)).toEqual([]);

      const remove = (cookie: string, id = saved.id) =>
        api().delete(`/api/observations/${id}`).set({ cookie });
      await remove(bela).expect(404);
      await remove(anna, 'not-an-id').expect(400);
      await remove(anna).expect(204);
      expect(await list(anna)).toEqual([]);
    });

    it('refuses an observation that breaks the contract', async () => {
      const cookie = await signIn('contract@example.com');
      await post('observations', { ...OBSERVATION, rating: 101 }, cookie).expect(400);
      await post('observations', { ...OBSERVATION, end: at(5) }, cookie).expect(400);
    });

    it('stops at 50 observations a day', async () => {
      const cookie = await signIn('flood@example.com');
      const sent = Array.from({ length: 50 }, () => post('observations', OBSERVATION, cookie));
      for (const res of await Promise.all(sent)) expect(res.status).toBe(201);
      await post('observations', OBSERVATION, cookie).expect(429);
    });

    describe('premium', () => {
      /** Jogosultság a megadott óráig (negatív: lejárt). */
      async function grant(email: string, hours: number): Promise<Date> {
        const validUntil = new Date(at(hours));
        const db = await connect(databaseUrl);
        try {
          const [owner] = await db.select().from(user).where(eq(user.email, email));
          await db
            .insert(subscription)
            .values({ userId: owner!.id, provider: 'gift', validUntil })
            .onConflictDoUpdate({
              target: [subscription.userId, subscription.provider],
              set: { validUntil },
            });
        } finally {
          await db.$client.end();
        }
        return validUntil;
      }
      const until = async (cookie: string) =>
        (await api().get('/api/premium').set({ cookie }).expect(200)).body as unknown;
      const urls = (paths: string[], cookie = '') => post('premium/urls', { paths }, cookie);

      it('is closed without a sign-in and without a subscription', async () => {
        expect(await until('')).toEqual({ until: null });
        await urls([PREMIUM_FILE]).expect(401);
        const cookie = await signIn('free@example.com');
        expect(await until(cookie)).toEqual({ until: null });
        await urls([PREMIUM_FILE], cookie).expect(403);
      });

      it('signs the files of a run until the subscription ends', async () => {
        const email = 'premium@example.com';
        const cookie = await signIn(email);
        const end = await grant(email, 1);
        expect(await until(cookie)).toEqual({ until: end.toISOString() });

        const res = await urls([PREMIUM_FILE], cookie).expect(200);
        expect(res.text).not.toContain(PREMIUM.PREMIUM_SECRET_ACCESS_KEY);
        const signed = new URL(PremiumUrlsResponse.parse(res.body).urls[PREMIUM_FILE]!);
        expect(signed.origin + signed.pathname).toBe(`https://r2.test/data/${PREMIUM_FILE}`);
        expect(signed.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
        expect(Number(signed.searchParams.get('X-Amz-Expires'))).toBeLessThanOrEqual(86_400);

        await grant(email, -1);
        expect(await until(cookie)).toEqual({ until: null });
        await urls([PREMIUM_FILE], cookie).expect(403);
      });

      it('signs nothing else in the bucket', async () => {
        const email = 'curious@example.com';
        const cookie = await signIn(email);
        await grant(email, 1);
        await urls(['archive/2026123100.nc'], cookie).expect(400);
        await urls([PREMIUM_FILE, 'premium/runs/2026123100/../../x.json'], cookie).expect(400);
      });

      it('exports the subscription, and deletes it with the account', async () => {
        const email = 'gift@example.com';
        const cookie = await signIn(email);
        const end = await grant(email, 1);
        const res = await api().get('/api/account/export').set({ cookie }).expect(200);
        expect(AccountExport.parse(res.body).subscriptions).toMatchObject([
          { provider: 'gift', validUntil: end.toISOString() },
        ]);
        await post('auth/delete-user', {}, cookie).expect(200);
        expect(await until(await signIn(email))).toEqual({ until: null });
      });
    });

    it('exports everything about the user, and deletes it with the account', async () => {
      const email = 'leaving@example.com';
      const cookie = await signIn(email);
      await post('auth/update-user', { name: 'Kata' }, cookie).expect(200);
      await post('observations', OBSERVATION, cookie).expect(201);

      const res = await api().get('/api/account/export').set({ cookie }).expect(200);
      const data = AccountExport.parse(res.body);
      expect(data.user).toMatchObject({ email, name: 'Kata' });
      expect(data.sessions).toHaveLength(1);
      expect(data.observations).toHaveLength(1);
      expect(JSON.stringify(res.body)).not.toMatch(/token/i);

      await post('auth/delete-user', {}, cookie).expect(200);
      await api().get('/api/observations').set({ cookie }).expect(401);
      const again = await signIn(email);
      const fresh = await api().get('/api/account/export').set({ cookie: again }).expect(200);
      expect(AccountExport.parse(fresh.body)).toMatchObject({
        user: { name: '' },
        observations: [],
      });
    });
  });
});
