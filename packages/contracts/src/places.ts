import { z } from 'zod';

/** Egy helykereső-találat; most a Photonból alakítja a web, később a saját API adja (`GET /api/places/search`). */
export const Place = z.object({
  id: z.string(),
  name: z.string(),
  /** Pontosító sor: település, megye, ország (vesszővel). */
  detail: z.string(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** OSM-címke (`kulcs=érték`), pl. `natural=peak`, `place=village`. */
  kind: z.string(),
});
export type Place = z.infer<typeof Place>;

export const PlaceSearchResponse = z.object({ places: z.array(Place) });
export type PlaceSearchResponse = z.infer<typeof PlaceSearchResponse>;
