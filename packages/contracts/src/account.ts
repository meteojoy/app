import { z } from 'zod';
import { Observation } from './observations.js';

export const SignInMethod = z.enum(['google', 'email']);
export type SignInMethod = z.infer<typeof SignInMethod>;

/** `GET /api/account/methods`: a beállított belépési módok; üres, ha a fiókok nincsenek bekapcsolva. */
export const AccountMethodsResponse = z.object({
  methods: z.array(SignInMethod),
  /** Van-e Premium; ha nincs, a web a jogosultságot sem kérdezi le. */
  premium: z.boolean(),
});
export type AccountMethodsResponse = z.infer<typeof AccountMethodsResponse>;

/** `GET /api/account/export`: minden, amit a felhasználóról tárolunk (GDPR 15. és 20. cikk). */
export const AccountExport = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    createdAt: z.iso.datetime(),
  }),
  /** A belépési módok, pl. `google`; a kódos belépésnek nincs sora. */
  accounts: z.array(z.object({ provider: z.string(), createdAt: z.iso.datetime() })),
  sessions: z.array(
    z.object({
      createdAt: z.iso.datetime(),
      expiresAt: z.iso.datetime(),
      ipAddress: z.string().nullable(),
      userAgent: z.string().nullable(),
    }),
  ),
  observations: z.array(Observation),
  /** Premium-jogosultságok, a lejártak is; `provider`: honnan van, pl. `gift`. */
  subscriptions: z.array(
    z.object({
      provider: z.string(),
      validUntil: z.iso.datetime(),
      createdAt: z.iso.datetime(),
    }),
  ),
});
export type AccountExport = z.infer<typeof AccountExport>;
