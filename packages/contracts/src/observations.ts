import { z } from 'zod';

/**
 * Amit a felhasználó a helyszínen látott; a zivatar, a köd, a jég és a felhőszintek modelljét ezzel
 * mérjük. A felhőfajták azonosítói ugyanazok, mint amiket az app a pont buborékában becsül.
 */
export const Phenomenon = z.enum([
  // az ég
  'sun',
  'partly',
  'cloud',
  // felhőfajták, fentről lefelé, és a felhőtenger, ha a megfigyelő fölötte állt
  'cirrus',
  'cirrostratus',
  'altocumulus',
  'altostratus',
  'cumulus',
  'stratocumulus',
  'stratus',
  'nimbostratus',
  'cumulonimbus',
  'cloud-sea',
  // jelenségek
  'fog',
  'rain',
  'snow',
  'thunder',
  'wind',
  'ice',
]);
export type Phenomenon = z.infer<typeof Phenomenon>;

const HOUR_MS = 3_600_000;
/** Ennyi eltérést engedünk a böngésző és a szerver órája között. */
const CLOCK_SKEW_MS = 5 * 60_000;
/** Ennél régebbi napra nincs modelladat, amivel összevethetnénk. */
const EARLIEST = Date.parse('2015-01-01T00:00:00Z');

const fields = {
  /** A tevékenység azonosítója (a manifest `activities[].id`-ja). */
  activity: z.string().regex(/^[a-z][a-z-]{0,31}$/),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** A hely neve, ahogy a felületen látszott; üres, ha nincs. */
  place: z.string().trim().max(100),
  start: z.iso.datetime(),
  end: z.iso.datetime(),
  /** Mennyire felelt meg az idő a tevékenységhez: 0 = nagyon nem, 100 = tökéletes (mint az index). */
  rating: z.int().min(0).max(100),
  phenomena: z.array(Phenomenon).max(Phenomenon.options.length),
  note: z.string().trim().max(500),
};

/**
 * `POST /api/observations`. A helyet kb. 100 m-re kerekítjük: a modellrácshoz (0,1°) bőven elég, és
 * kevesebbet árul el a felhasználóról.
 */
export const ObservationInput = z
  .object({
    ...fields,
    lat: fields.lat.transform(round3),
    lon: fields.lon.transform(round3),
    place: fields.place.default(''),
    phenomena: fields.phenomena.default([]).transform((seen) => [...new Set(seen)]),
    note: fields.note.default(''),
  })
  .refine(({ start, end }) => Date.parse(end) > Date.parse(start), {
    message: 'end must be after start',
    path: ['end'],
  })
  .refine(({ start, end }) => Date.parse(end) - Date.parse(start) <= 24 * HOUR_MS, {
    message: 'must not be longer than 24 hours',
    path: ['end'],
  })
  .refine(({ end }) => Date.parse(end) <= Date.now() + CLOCK_SKEW_MS, {
    message: 'must not be in the future',
    path: ['end'],
  })
  .refine(({ start }) => Date.parse(start) >= EARLIEST, {
    message: 'must not be before 2015',
    path: ['start'],
  });
/** Amit a kliens küld (az alapértékek elhagyhatók). */
export type ObservationInput = z.input<typeof ObservationInput>;
/** Az ellenőrzött, kiegészített bemenet, ahogy az API menti. */
export type NewObservation = z.output<typeof ObservationInput>;

export const ObservationId = z.uuid();

export const Observation = z.object({
  id: ObservationId,
  ...fields,
  createdAt: z.iso.datetime(),
});
export type Observation = z.infer<typeof Observation>;

/** `GET /api/observations`: a bejelentkezett felhasználó észlelései, a legfrissebb elöl. */
export const ObservationsResponse = z.object({ observations: z.array(Observation) });
export type ObservationsResponse = z.infer<typeof ObservationsResponse>;

function round3(degrees: number): number {
  return Math.round(degrees * 1000) / 1000;
}
