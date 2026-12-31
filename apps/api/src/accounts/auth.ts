import { Logger } from '@nestjs/common';
import type { SignInMethod } from '@meteojoy/contracts';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import type { Database } from '../db/database.js';
import * as schema from './accounts.schema.js';
import { sendCode } from './mail.js';

const logger = new Logger('Accounts');

/**
 * Belépés jelszó nélkül: Google-fiókkal vagy e-mailben kapott kóddal (ADR-0012). Kód és nem link,
 * mert a levél gyakran másik eszközön nyílik meg, és a levelezők előnézete a linket elhasználná.
 *
 * `null`, ha az `AUTH_SECRET` vagy a `WEB_URL` hiányzik: ilyenkor a fiókok ki vannak kapcsolva.
 */
export function createAuth(db: Database, env: NodeJS.ProcessEnv = process.env) {
  const { AUTH_SECRET: secret, WEB_URL: baseURL } = env;
  if (!secret || !baseURL) return null;

  const google =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
      : undefined;
  const mailer =
    env.RESEND_API_KEY && env.MAIL_FROM
      ? { key: env.RESEND_API_KEY, from: env.MAIL_FROM }
      : undefined;
  // fejlesztéskor levelezőszolgáltató nélkül a kód a naplóba kerül
  const logCodes = !mailer && env.NODE_ENV !== 'production';
  const byEmail = mailer !== undefined || logCodes;
  const methods: SignInMethod[] = [
    ...(google ? (['google'] as const) : []),
    ...(byEmail ? (['email'] as const) : []),
  ];

  /** Kérések, amelyek levele nem ment ki. A plugin ezt csak naplózná, és sikert válaszolna. */
  const unsent = new WeakSet<Request>();

  const auth = betterAuth({
    appName: 'MeteoJoy',
    // a web címe, nem az API-é: a böngésző a web `/api` útvonalát hívja, így a süti első féltől jön
    baseURL,
    basePath: '/api/auth',
    secret,
    telemetry: { enabled: false },
    database: drizzleAdapter(db, { provider: 'pg', schema, transaction: true }),
    socialProviders: google && {
      google: { ...google, mapProfileToUser: () => ({ image: undefined }) },
    },
    databaseHooks: {
      account: {
        create: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
        update: { before: async (account) => ({ data: { ...account, ...NO_TOKENS } }) },
      },
    },
    hooks: {
      after: createAuthMiddleware(async ({ request }) => {
        if (request && unsent.has(request)) {
          throw new APIError('SERVICE_UNAVAILABLE', { message: 'The code could not be sent' });
        }
      }),
    },
    user: { deleteUser: { enabled: true } },
    // Fél év, és minden használat újrakezdi (naponta legfeljebb egyszer ír): aki félévente benéz,
    // annak nem kell újra belépnie. A fiók törléséhez elég a felületen megerősíteni.
    session: { expiresIn: 180 * DAY, updateAge: DAY, freshAge: 0 },
    advanced: {
      // kiírva, mert tesztben alapból kikapcsolna, és akkor a teszt mást mérne, mint az éles
      disableOriginCheck: false,
      // a Cloudflare írja felül, és a szerver csak a Cloudflare-től fogad kapcsolatot (Caddyfile)
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    rateLimit: {
      // ponytail: a pages.dev-ről minden kérés ugyanazzal az IP-vel érkezik (a Pages-worker másik
      // zónában van), ezért ezek közös korlátok. A meteojoy.com-on már felhasználónként számolnak;
      // ha előbb visszaélnének vele, a Better Auth captcha-pluginja (Turnstile) a következő lépés.
      customRules: {
        '/email-otp/send-verification-otp': { window: 60, max: 10 },
        '/sign-in/email-otp': { window: 60, max: 30 }, // egy kódra így is csak 3 próba jut
      },
    },
    // Levelező nélkül a végpontok sem élhetnek: a plugin a küldés előtt menti a kódot, a küldés
    // hibáját pedig elnyeli, így a soha ki nem küldött kód is próbálgatható lenne.
    plugins: byEmail
      ? [
          emailOTP({
            disableSignUp: false,
            storeOTP: 'hashed',
            async sendVerificationOTP({ email, otp, type }, ctx) {
              if (type !== 'sign-in') return; // jelszó nincs, így visszaállító kód sem
              if (mailer) {
                const lang = ctx?.request?.headers.get('accept-language')?.startsWith('hu')
                  ? 'hu'
                  : 'en';
                try {
                  await sendCode(mailer, email, otp, lang);
                } catch (error) {
                  if (ctx?.request) unsent.add(ctx.request);
                  throw error; // a naplóba
                }
              } else {
                logger.log(`Sign-in code for ${email}: ${otp}`);
              }
            },
          }),
        ]
      : [],
  });
  return { auth, methods };
}

const DAY = 86_400;
/** A Google-fiókhoz csak a belépéskor nyúlunk, ezért a tokenjeit nem mentjük. */
const NO_TOKENS = { accessToken: null, refreshToken: null, idToken: null };
