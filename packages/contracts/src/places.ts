import { z } from 'zod';

/** A felület nyelvei; a találat neve és pontosító sora ezen a nyelven jön, ha van ilyen név. */
export const PlaceLanguage = z.enum(['en', 'hu']);
export type PlaceLanguage = z.infer<typeof PlaceLanguage>;

/**
 * `GET /api/places/search` lekérdezési paraméterei. A `lat`/`lon` a térkép közepe: a közeli
 * találatok előrébb kerülnek; nélküle csak a szöveg és a hely fontossága számít.
 */
export const PlaceSearchQuery = z
  .object({
    q: z.string().trim().min(2).max(100),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
    lang: PlaceLanguage.default('en'),
  })
  .refine((query) => (query.lat === undefined) === (query.lon === undefined), {
    message: 'lat and lon go together',
    path: ['lon'],
  });
export type PlaceSearchQuery = z.infer<typeof PlaceSearchQuery>;

/** Egy helykereső-találat: a saját API adja (`GET /api/places/search`), tartaléknak a Photonból alakítja a web. */
export const Place = z.object({
  id: z.string(),
  name: z.string(),
  /** Pontosító sor: megye, ország (vesszővel); a határon álló helynél az országok (`/` jellel). */
  detail: z.string(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** OSM-címke (`kulcs=érték`), pl. `natural=peak`, `place=village`. */
  kind: z.string(),
});
export type Place = z.infer<typeof Place>;

export const PlaceSearchResponse = z.object({ places: z.array(Place) });
export type PlaceSearchResponse = z.infer<typeof PlaceSearchResponse>;

/** `GET /api/places/nearest` lekérdezési paraméterei: a térképen választott pont. */
export const PlaceNearestQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  lang: PlaceLanguage.default('en'),
});
export type PlaceNearestQuery = z.infer<typeof PlaceNearestQuery>;

export const PlaceNearestResponse = z.object({
  /**
   * A csúcs, ha a pont azon van (200 m-en belül); különben a települése vagy a hozzá legközelebbi.
   * `null`, ha kb. 30 km-en belül nincs.
   */
  place: Place.nullable(),
  /** A pont a csúcson vagy a településen van (a fajtája szerinti körzetében), nem csak a közelében. */
  within: z.boolean(),
});
export type PlaceNearestResponse = z.infer<typeof PlaceNearestResponse>;
