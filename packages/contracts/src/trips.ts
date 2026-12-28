// Utazástervező (ADR-0007): a pipeline futásonként és tevékenységenként írja a reptéri napi
// indexeket (`{free|premium}/runs/{run}/trips/{activity}.json`); a manifest `trips` listája mutatja.
import { z } from 'zod';
import { LocalizedText, RunId } from './manifest.ts';

export const TRIPS_SCHEMA_VERSION = 1;

/** IATA-reptérkód. */
export const Iata = z.string().regex(/^[A-Z]{3}$/);

export const AirportDays = z
  .object({
    index: z
      .array(z.int().min(0).max(100).nullable())
      .describe('Daily index of the area, one per day; null: no cell of the area has a value.'),
    best: z
      .array(z.tuple([z.number(), z.number()]).nullable())
      .describe('[lat, lon] of the best cell of the area, one per day.'),
    predictability: z
      .array(z.int().min(0).max(100).nullable())
      .optional()
      .describe(
        'Mean predictability (0–100 %, as the predictability layer) of the area cells, one per ' +
          'day; null: the ensemble does not cover the day. Missing: no ensemble for the run.',
      ),
  })
  .describe('Values per day, in the order of `days`.');
export type AirportDays = z.infer<typeof AirportDays>;

export const AirportIndex = z
  .object({
    schema_version: z.literal(TRIPS_SCHEMA_VERSION),
    run_id: RunId,
    activity: z.string().regex(/^[a-z][a-z0-9_]*$/),
    days: z.array(z.iso.date()).min(1).describe('UTC days of the values.'),
    airports: z
      .record(Iata, AirportDays)
      .describe('Airports with at least one value; a missing airport has no data.'),
  })
  .describe(
    "Daily activity index per airport, taken from the activity's area around the airport (a " +
      'percentile of the cells within a radius), not from the airport point itself.',
  );
export type AirportIndex = z.infer<typeof AirportIndex>;

export const airportIndexJsonSchema = () =>
  z.toJSONSchema(AirportIndex, { target: 'draft-2020-12', io: 'input' });

// Hegyvidékek napi indexe a közeli úti célok rangsorához („Hova menjek?”) és a heti képhez
// (`free/runs/{run}/mountains/{activity}.json`); a manifest `mountains` listája mutatja.
export const MOUNTAINS_SCHEMA_VERSION = 1;

const perDay = <T extends z.ZodType>(value: T) => z.array(value.nullable());

export const RangeWeather = z
  .object({
    t_min: perDay(z.number()).describe('Lowest temperature, °C.'),
    t_max: perDay(z.number()).describe('Highest temperature, °C.'),
    precip: perDay(z.number().min(0)).describe('Precipitation, mm.'),
    gust: perDay(z.int().min(0)).describe('Strongest gust, km/h.'),
    sunshine: perDay(z.number().min(0).max(24)).describe('Hours of sunshine.'),
    window: perDay(z.tuple([z.iso.datetime(), z.iso.datetime()])).describe(
      'Start and end of the best hours of the day (UTC).',
    ),
    limiting: perDay(z.string().regex(/^[a-z][a-z0-9_]*$/)).describe(
      'What takes the most points from the index: a factor id of the activity, or `cutoff`; ' +
        'null: nothing takes a noticeable part.',
    ),
  })
  .describe(
    'Weather of the hours that count in the daily index (daylight for a daytime activity): ' +
      'the median of the cells of the range.',
  );
export type RangeWeather = z.infer<typeof RangeWeather>;

export const RangePeak = z
  .object({
    name: LocalizedText,
    elevation: z.number().describe('Metres above sea level (OpenStreetMap, ODbL).'),
    t_min: perDay(z.number()).describe('Lowest temperature on the summit, °C.'),
    t_max: perDay(z.number()).describe('Highest temperature on the summit, °C.'),
    wind: perDay(z.int().min(0)).describe('Strongest mean wind on the summit, km/h.'),
    gust: perDay(z.int().min(0)).describe('Strongest gust on the summit, km/h.'),
  })
  .describe('A chosen summit of the range from the peak forecast, over the same hours.');
export type RangePeak = z.infer<typeof RangePeak>;

export const MountainDays = AirportDays.extend({
  name: LocalizedText,
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  weather: RangeWeather.optional(),
  peak: RangePeak.optional().describe('Missing: no peak forecast for the run or the range.'),
}).describe('Centre of the range and its values per day, in the order of `days`.');
export type MountainDays = z.infer<typeof MountainDays>;

export const MountainIndex = z
  .object({
    schema_version: z.literal(MOUNTAINS_SCHEMA_VERSION),
    run_id: RunId,
    activity: z.string().regex(/^[a-z][a-z0-9_]*$/),
    days: z.array(z.iso.date()).min(1).describe('UTC days of the values.'),
    mountains: z
      .record(z.string().regex(/^[a-z][a-z0-9-]*$/), MountainDays)
      .describe('Mountain ranges with at least one value, by id.'),
  })
  .describe(
    'Daily activity index per mountain range: the same percentile of the cells as for an ' +
      'airport, within the radius of the range.',
  );
export type MountainIndex = z.infer<typeof MountainIndex>;

export const mountainIndexJsonSchema = () =>
  z.toJSONSchema(MountainIndex, { target: 'draft-2020-12', io: 'input' });

// A jó és a kiváló napok száma hónaponként az elmúlt évben, hetente frissül, rögzített útvonalon
// (`free/history/mountains/{activity}.json`); a manifest nem hivatkozik rá.
export const MOUNTAIN_MONTHS_SCHEMA_VERSION = 1;

const perMonth = z.array(z.int().min(0).max(31)).length(12);

export const RangeMonths = z
  .object({
    days: perMonth.describe('Days with a value.'),
    good: perMonth.describe('Days with an index of at least 60, the excellent ones included.'),
    excellent: perMonth.describe('Days with an index of at least 80.'),
  })
  .describe('Number of days per calendar month, January first.');
export type RangeMonths = z.infer<typeof RangeMonths>;

export const MountainMonths = z
  .object({
    schema_version: z.literal(MOUNTAIN_MONTHS_SCHEMA_VERSION),
    activity: z.string().regex(/^[a-z][a-z0-9_]*$/),
    first: z.iso.date().describe('First UTC day; at most a year before `last`.'),
    last: z.iso.date(),
    mountains: z
      .record(z.string().regex(/^[a-z][a-z0-9-]*$/), RangeMonths)
      .describe('Mountain ranges by id; a range that the coarse grid does not suit is missing.'),
  })
  .describe(
    'Good and excellent days of the past year per mountain range, from short-range forecasts on ' +
      'a coarser grid than the map; not measurements.',
  );
export type MountainMonths = z.infer<typeof MountainMonths>;

export const mountainMonthsJsonSchema = () =>
  z.toJSONSchema(MountainMonths, { target: 'draft-2020-12', io: 'input' });

// Fapados közvetlen útvonalak: a pipeline havonta írja a `free/trips/routes.json`-t (rögzített
// útvonal, a manifest nem hivatkozik rá). A forrás licence (`source`) forrásmegjelölést kér.
export const ROUTES_SCHEMA_VERSION = 1;

/** Légitársaság IATA-kódja. */
export const AirlineCode = z.string().regex(/^[A-Z0-9]{2}$/);

export const Route = z.object({
  to: Iata,
  airline: AirlineCode,
  seasonal: z
    .literal(true)
    .optional()
    .describe('Seasonal route; the source does not say which season.'),
  begins: z.iso.date().optional().describe('First flight, when it is still ahead.'),
  ends: z.iso.date().optional().describe('Last flight, when it is announced.'),
  days: z
    .array(z.int().min(1).max(7))
    .optional()
    .describe(
      'ISO weekdays (1 = Monday) with a departure in the current schedule, only on routes from ' +
        'the main departure airports; missing: unknown. The return leg is assumed to fly on ' +
        'the same days (low-cost aircraft turn around the same day).',
    ),
});
export type Route = z.infer<typeof Route>;

/** Program, amire a reptér körzete jó; a szörf egyelőre csak címke, tevékenység-index nélkül. */
export const TripCategory = z.enum([
  'hiking',
  'cycling',
  'beach',
  'sightseeing',
  'sailing',
  'surf',
]);
export type TripCategory = z.infer<typeof TripCategory>;

export const RouteAirport = z.object({
  name: z.string(),
  city: z.string(),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .describe('ISO 3166-1 alpha-2.'),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  tags: z
    .array(TripCategory)
    .min(1)
    .max(3)
    .optional()
    .describe(
      'The strongest activities of the area around the airport, strongest first: two at most ' +
        'from the data, three only by manual correction. A trip planner for an activity lists ' +
        'only the destinations with its tag. Missing: none.',
    ),
});
export type RouteAirport = z.infer<typeof RouteAirport>;

export const RouteNetwork = z
  .object({
    schema_version: z.literal(ROUTES_SCHEMA_VERSION),
    generated_at: z.iso.datetime(),
    source: z.string().describe('Data source and its licence, to be shown as attribution.'),
    airlines: z.record(AirlineCode, z.string()).describe('Airline names by IATA code.'),
    airports: z.record(Iata, RouteAirport).describe('Every airport that appears in `routes`.'),
    routes: z
      .record(Iata, z.array(Route))
      .describe('Routes by departure airport, one entry per destination and airline.'),
  })
  .describe(
    'Direct low-cost routes between the airports of the map domain. Without days of the week: ' +
      'the exact dates are checked on the booking link.',
  );
export type RouteNetwork = z.infer<typeof RouteNetwork>;

export const routeNetworkJsonSchema = () =>
  z.toJSONSchema(RouteNetwork, { target: 'draft-2020-12', io: 'input' });
