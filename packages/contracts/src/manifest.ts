// A pipeline → app fájlszerződés (R2). A pipeline ezt a sémát (manifest.schema.json) validálja,
// az app pedig ezzel olvassa a futásokat. Törő változásnál új schema_version kell.
import { z } from 'zod';

export const MANIFEST_SCHEMA_VERSION = 1;

/** Futásazonosító: a modellfutás kezdete UTC-ben, `YYYYMMDDHH`. */
export const RunId = z.string().regex(/^\d{10}$/);

/** Fájl útvonala a bucket gyökeréhez képest; a `premium/` alatti fájlokhoz aláírt URL kell. */
export const FilePath = z.string().regex(/^(free|premium)\/[A-Za-z0-9_\-./]+$/);

export const Model = z
  .enum(['ifs', 'icon-eu', 'ifs-ens', 'icon-ch2'])
  .describe(
    'ifs-ens: the 50 perturbed members of the ECMWF ensemble (predictability layers). ' +
      'icon-ch2: the 2.1 km Alpine model of MeteoSwiss (only in a region).',
  );
export type Model = z.infer<typeof Model>;

export const LocalizedText = z.object({ hu: z.string().min(1), en: z.string().min(1) });

export const Fallback = z
  .object({
    level: z.enum(['previous_run', 'other_model']),
    reason: z.string().min(1),
  })
  .describe('Set when the published data is not the latest regular run of the primary source.');

export const Attribution = z.object({
  name: z.string().min(1),
  license: z.string().min(1),
  url: z.url(),
});

export const TileSet = z
  .object({
    format: z.literal('png'),
    size: z.literal(257),
    sampling: z
      .literal('corners')
      .describe('Sample i of a tile lies at tile coordinate x + i / 256, so edges are shared.'),
    min_zoom: z.int().min(0),
    max_zoom: z.int().max(12),
    bounds: z
      .tuple([z.number(), z.number(), z.number(), z.number()])
      .describe('[west, south, east, north] in degrees.'),
  })
  .describe('Web Mercator data tiles, one PMTiles archive per layer.');

export const Encoding = z
  .object({
    scale: z.number().positive(),
    offset: z.number(),
    nodata: z.int().min(0).max(255),
    unit: z.string().min(1),
  })
  .describe('value = pixel * scale + offset; a pixel equal to nodata has no value (e.g. sea).');

export const LayerTime = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hour'), valid: z.iso.datetime() }),
  z.object({ type: z.literal('day'), date: z.iso.date() }).describe('Daily value (UTC day).'),
]);

const layerBase = {
  id: z.string().min(1),
  model: Model,
  time: LayerTime,
  access: z.enum(['free', 'premium']),
  path: FilePath,
  encoding: Encoding,
};

export const Layer = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('index'), activity: z.string().min(1), ...layerBase }),
  z
    .object({ kind: z.literal('raw'), variable: z.string().min(1), ...layerBase })
    .describe(
      'A variable of the forecast, the same for every activity. For a day: the highest value of ' +
        't2m, wind10m, gust10m and cape, the sum of precip, the mean of cloud, the hours of ' +
        'sunshine, and the chance of thunder in daylight. These are only for free days, except ' +
        'sunshine and thunder.',
    ),
  z
    .object({ kind: z.literal('predictability'), activity: z.string().min(1), ...layerBase })
    .describe(
      'Share of the ensemble members (0–100 %) whose index lies close to the ' +
        'ensemble median, for the index layer of the same activity and time.',
    ),
  z
    .object({ kind: z.literal('change'), activity: z.string().min(1), ...layerBase })
    .describe(
      'How much the daily index has changed (−100 to 100 points) since the run about a day ' +
        'earlier (24–36 hours); only for free days, left out when there is no such run.',
    ),
  z
    .object({ kind: z.literal('warning'), activity: z.string().min(1), ...layerBase })
    .describe(
      'Where the warning of the activity applies: 100 there, 0 or nodata elsewhere. For a day: ' +
        'in at least one hour that makes up the daily value. Left out when it applies nowhere.',
    ),
]);
export type Layer = z.infer<typeof Layer>;

export const PointField = z
  .object({
    id: z.string().min(1),
    kind: z
      .enum([
        'variable',
        'index',
        'score',
        'cutoff',
        'day_mean',
        'past_day_mean',
        'other_model',
        'best_window',
        'best_window_start',
        'predictability',
        'day_predictability',
        'day_low',
        'day_high',
        'low',
        'high',
        'warning',
        'counted',
      ])
      .describe(
        'predictability, day_predictability: as the predictability layer, per step or per day. ' +
          'day_low, day_high: the 10th and 90th ensemble percentile of the daily value, shifted ' +
          'so that the ensemble median falls on day_mean. low, high: the same per step for the ' +
          'step field whose id is this id without the /low or /high suffix (an index or a ' +
          'variable); for precipitation the raw ensemble range, not shifted. ' +
          'past_day_mean: day_mean as an earlier run of the last five days had it, one field per ' +
          'run, oldest first; runs with another version of the activity are left out. ' +
          'other_model: what the model of the field alone gives for a day that the run takes ' +
          'from another model (see the model of the day layer), nodata on the other days: the ' +
          'daily index for an activity; for a variable the value of its raw day layer. ' +
          'warning: 1 where the warning of the activity applies. counted: 1 where the step makes ' +
          'up the daily value; only when that is not simply every step in daylight.',
      ),
    variable: z.string().min(1).optional().describe('For variable and score fields.'),
    activity: z.string().min(1).optional().describe('For every field except variables.'),
    factor: z.string().min(1).optional().describe('For score fields.'),
    run: z.iso.datetime().optional().describe('For past_day_mean fields: time of that run.'),
    model: Model.optional().describe('For other_model fields.'),
    type: z.enum(['i16', 'u8']).describe('Little-endian.'),
    scale: z.number().positive(),
    offset: z.number(),
    nodata: z.int(),
    unit: z.string().min(1),
    time: z.enum(['step', 'day']).describe('Values per pack step or per pack day.'),
    interpolation: z
      .enum(['bilinear', 'nearest'])
      .describe('nearest: take the cell with the largest weight (flags, hours).'),
  })
  .describe('value = raw * scale + offset; raw == nodata has no value.');
export type PointField = z.infer<typeof PointField>;

export const PointPack = z.object({
  access: z.enum(['free', 'premium']),
  path: FilePath,
  steps: z.array(z.iso.datetime()).describe('Valid times of the step fields.'),
  days: z.array(z.iso.date()).describe('UTC days of the day fields.'),
  activity: z
    .string()
    .min(1)
    .optional()
    .describe(
      'The pack holds the fields of this activity. Missing: every field whose activity has no ' +
        'pack of its own with the same access (always so for the peaks).',
    ),
});
export type PointPack = z.infer<typeof PointPack>;

export const Points = z
  .object({
    grid: z
      .object({
        north: z.number(),
        west: z.number(),
        step: z.number().positive(),
        rows: z.int().min(2),
        cols: z.int().min(2),
      })
      .describe('Cell (i, j) lies at lat = north - i * step, lon = west + j * step.'),
    block: z.int().min(1),
    zoom: z.int().min(0),
    fields: z.array(PointField).min(1),
    packs: z.array(PointPack).min(1),
  })
  .describe(
    'Full-precision time series per grid cell, in PMTiles archives. Tile (zoom, x, y) holds the ' +
      '(block + 1)² cells from row y * block and column x * block (edges shared, so a bilinear ' +
      'quad always fits one tile), gzip-compressed. The fields are split between the packs of the ' +
      'same access, which have the same steps, days and tiles: one pack per activity and one for ' +
      'the rest. Payload: the fields of the pack in the order of the list, each a ' +
      '(time, cell) array, cells row-major; cells outside the grid are nodata. A tile with no ' +
      'land is missing.',
  );
export type Points = z.infer<typeof Points>;

export const PeakLevel = z
  .enum(['summit', 'mid', 'valley'])
  .describe('summit: the elevation of the peak; mid and valley: the two lower heights.');
export type PeakLevel = z.infer<typeof PeakLevel>;

export const PeakField = PointField.pick({
  id: true,
  kind: true,
  variable: true,
  activity: true,
  factor: true,
  unit: true,
  time: true,
})
  .extend({
    level: PeakLevel.optional().describe(
      'The height the value belongs to; missing for a value of the whole peak, such as the ' +
        'freezing level.',
    ),
  })
  .describe('A series of every peak: plain numbers in unit, rounded by the pipeline.');
export type PeakField = z.infer<typeof PeakField>;

export const Peaks = z
  .object({
    zoom: z.int().min(0).max(14),
    fields: z.array(PeakField).min(1),
    packs: z.array(PointPack).min(1),
  })
  .describe(
    'Forecast for the peaks of the peak list (OpenStreetMap, ODbL) at their own height and two ' +
      'lower heights, in PMTiles archives. Tile (zoom, x, y) is the Web Mercator tile that holds ' +
      'the position of its peaks; its payload is a PeakTile document (UTF-8 JSON), ' +
      'gzip-compressed. A tile with no peak is missing.',
  );
export type Peaks = z.infer<typeof Peaks>;

export const PeakTile = z
  .object({
    peaks: z
      .array(
        z.object({
          osm_id: z.int().positive().describe('OpenStreetMap node id.'),
          lat: z.number().min(-90).max(90),
          lon: z.number().min(-180).max(180),
          elevation: z.number().describe('Metres, from the OpenStreetMap ele tag.'),
          levels: z
            .object({ summit: z.number(), mid: z.number(), valley: z.number() })
            .describe('Height of each level in metres; summit equals elevation.'),
          values: z
            .array(z.array(z.number().nullable()))
            .describe(
              'One series per field of the manifest, in its order, aligned with the steps or ' +
                'days of the pack; null: no value.',
            ),
        }),
      )
      .min(1)
      .describe('Selected peaks lie at least 1 km apart.'),
  })
  .describe('Payload of a peak tile.');
export type PeakTile = z.infer<typeof PeakTile>;

export const ActivityDaily = z
  .object({
    hours: z
      .enum(['daylight', 'all'])
      .describe(
        'Hours that make up the daily value. daylight: the activity needs daylight, so the ' +
          'hourly index is not meaningful in the dark.',
      ),
    best_window_hours: z.int().min(1).max(24).describe('Length of the best window in hours.'),
  })
  .describe('How the daily value is formed from the hourly index.');

export const Activity = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  version: z.int().min(1),
  name: LocalizedText,
  daily: ActivityDaily.optional().describe(
    'Always written since 2026-12-21; missing only in older manifests.',
  ),
  warning: LocalizedText.optional().describe(
    'A danger of the activity that the index does not include, shown separately.',
  ),
});

export const TripsFile = z
  .object({
    activity: z.string().min(1),
    access: z.enum(['free', 'premium']),
    path: FilePath,
  })
  .describe('Daily index per airport for the trip planner (see the trips contract).');
export type TripsFile = z.infer<typeof TripsFile>;

export const Region = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]*$/),
    model: Model.describe('The high-resolution model of the region.'),
    bounds: TileSet.shape.bounds,
    manifest: FilePath,
  })
  .describe(
    'A part of the map on a finer grid. Its manifest is a Manifest of its own, with tiles, index ' +
      'and predictability layers and points, but no thunder or warning layers, peaks or trips. It has the ' +
      'same activities, and the same hours and days as the free layers and packs of this run, so ' +
      'the two are interchangeable inside the bounds; the values meet at the edge of the bounds. ' +
      'The tiles and the point grid reach a little beyond the bounds.',
  );
export type Region = z.infer<typeof Region>;

export const Manifest = z.object({
  schema_version: z.literal(MANIFEST_SCHEMA_VERSION),
  run: z.object({
    id: RunId,
    model: Model,
    time: z.iso.datetime(),
    published_at: z.iso.datetime(),
    fallback: Fallback.nullable(),
  }),
  attribution: z.array(Attribution).min(1),
  tiles: TileSet,
  activities: z.array(Activity).min(1),
  layers: z.array(Layer).min(1),
  points: Points.optional(),
  peaks: Peaks.optional(),
  trips: z
    .array(TripsFile)
    .optional()
    .describe('Only for activities that are offered in the trip planner.'),
  mountains: z
    .array(TripsFile)
    .optional()
    .describe('Daily index per mountain range (see the mountains contract); free days only.'),
  extremes: z
    .array(TripsFile)
    .optional()
    .describe('Extremes of the free days by country (see the extremes contract).'),
  regions: z
    .array(Region)
    .optional()
    .describe('Missing when no high-resolution model was available for the run.'),
});
export type Manifest = z.infer<typeof Manifest>;

/** `free/latest.json`: a pipeline ezt írja utolsóként, így az app sosem lát félkész futást. */
export const Latest = z.object({
  schema_version: z.literal(MANIFEST_SCHEMA_VERSION),
  run_id: RunId,
  manifest: FilePath,
  published_at: z.iso.datetime(),
});
export type Latest = z.infer<typeof Latest>;

export const History = z
  .object({
    schema_version: z.literal(MANIFEST_SCHEMA_VERSION),
    points: Points,
  })
  .describe(
    'free/history/latest.json: the index of the past year, independent of the runs. One point ' +
      'pack per activity, each with one index field on a coarser grid (IFS 0.25°), every 3 hours, ' +
      'from the first 12 hours of each run. The steps are evenly spaced; a missing run is nodata.',
  );
export type History = z.infer<typeof History>;

export const historyJsonSchema = () =>
  z.toJSONSchema(History, { target: 'draft-2020-12', io: 'input' });
export const manifestJsonSchema = () =>
  z.toJSONSchema(Manifest, { target: 'draft-2020-12', io: 'input' });
export const latestJsonSchema = () =>
  z.toJSONSchema(Latest, { target: 'draft-2020-12', io: 'input' });
export const peakTileJsonSchema = () =>
  z.toJSONSchema(PeakTile, { target: 'draft-2020-12', io: 'input' });
