import { z } from 'zod';

/** `GET /api/premium`: meddig él a Premium; `null`, ha nincs, vagy a kérés mögött nincs belépés. */
export const PremiumStatus = z.object({ until: z.iso.datetime().nullable() });
export type PremiumStatus = z.infer<typeof PremiumStatus>;

/** Egy futás Premium-fájlja: a manifest `access: premium` elemeinek útvonala, más fájl nem. */
export const PremiumPath = z
  .string()
  .max(200)
  .regex(/^premium\/runs\/\d{10}\/[\w/-]+\.(?:pmtiles|json)$/);

/**
 * `POST /api/premium/urls`: a futás Premium-fájljainak aláírása egyszerre. Egy tevékenység kb. 90
 * réteg, a közösekkel öt tevékenység is 600 alatt van.
 */
export const PremiumUrlsRequest = z.object({ paths: z.array(PremiumPath).min(1).max(1000) });
export type PremiumUrlsRequest = z.infer<typeof PremiumUrlsRequest>;

export const PremiumUrlsResponse = z.object({
  /** Útvonal → aláírt cím; a címhez a lejáratig más azonosítás nem kell. */
  urls: z.record(PremiumPath, z.url()),
  expires: z.iso.datetime(),
});
export type PremiumUrlsResponse = z.infer<typeof PremiumUrlsResponse>;
