// A pipeline → app fájlszerződés (R2). A pipeline ezt a sémát (manifest.schema.json) validálja,
// az app pedig ezzel olvassa a futásokat. Törő változásnál új schema_version kell.
import { z } from 'zod';

export const MANIFEST_SCHEMA_VERSION = 1;

/** Futásazonosító: a modellfutás kezdete UTC-ben, `YYYYMMDDHH`. */
export const RunId = z.string().regex(/^\d{10}$/);

/** Fájl útvonala a bucket gyökeréhez képest; a `premium/` alatti fájlokhoz aláírt URL kell. */
export const FilePath = z.string().regex(/^(free|premium)\/[A-Za-z0-9_\-./]+$/);

export const Model = z.enum(['ifs', 'icon-eu']);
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
  z.object({ kind: z.literal('raw'), variable: z.string().min(1), ...layerBase }),
  z.object({ kind: z.literal('predictability'), activity: z.string().min(1), ...layerBase }),
]);
export type Layer = z.infer<typeof Layer>;

export const Activity = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  version: z.int().min(1),
  name: LocalizedText,
});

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

export const manifestJsonSchema = () =>
  z.toJSONSchema(Manifest, { target: 'draft-2020-12', io: 'input' });
export const latestJsonSchema = () =>
  z.toJSONSchema(Latest, { target: 'draft-2020-12', io: 'input' });
