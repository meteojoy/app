import type { PointField, PointPack, Points } from '@meteojoy/contracts';
import { Archives, type UrlOf } from './archives';

/** Egy pont idősorai mezőnként (a manifest `points.fields` azonosítóival); `null`: nincs adat. */
export interface PointSeries {
  pack: PointPack;
  values: ReadonlyMap<string, readonly (number | null)[]>;
}

/** A pont helye a rácsban: a blokk (csempe) és a bilineáris négyes bal felső sarka a blokkban. */
export interface PointLocation {
  x: number;
  y: number;
  row: number;
  col: number;
  /** A ponton belüli tört eltolás (0–1) lefelé és jobbra. */
  dy: number;
  dx: number;
}

/** A rácson kívül `null`. */
export function locate(points: Points, lat: number, lon: number): PointLocation | null {
  const { north, west, step, rows, cols } = points.grid;
  const fi = (north - lat) / step;
  const fj = (lon - west) / step;
  if (!(fi >= 0 && fi <= rows - 1 && fj >= 0 && fj <= cols - 1)) return null;
  const i = Math.min(Math.floor(fi), rows - 2);
  const j = Math.min(Math.floor(fj), cols - 2);
  const y = Math.floor(i / points.block);
  const x = Math.floor(j / points.block);
  return { x, y, row: i - y * points.block, col: j - x * points.block, dy: fi - i, dx: fj - j };
}

/**
 * A csomag mezői, a tartalmuk sorrendjében: a tevékenységéi, vagy ha közös csomag, mindaz, aminek
 * nincs saját csomagja (az éves grafikonnál és a bontás előtti futásoknál minden mező).
 */
export function fieldsOf(points: Points, pack: PointPack): PointField[] {
  const own = new Set(points.packs.filter((p) => p.access === pack.access).map((p) => p.activity));
  return points.fields.filter(({ activity }) =>
    pack.activity ? activity === pack.activity : !activity || !own.has(activity),
  );
}

/**
 * Egy blokk mezőinek kiolvasása a pontra. Bilineárisan, ahogy a térkép shadere: a hiányzó sarkot
 * kihagyja és a súlyokat újranormálja, de ha a meglévő sarkok súlya 0,5 alatt van, nincs érték.
 * A `nearest` mezők (jelzők, órák) a legnagyobb súlyú sarok értékét kapják.
 */
export function readPoint(
  points: Points,
  pack: PointPack,
  payload: ArrayBuffer,
  at: PointLocation,
): PointSeries {
  const side = points.block + 1;
  const cells = side * side;
  const corner = at.row * side + at.col;
  const offsets = [corner, corner + 1, corner + side, corner + side + 1];
  const weights = [
    (1 - at.dy) * (1 - at.dx),
    (1 - at.dy) * at.dx,
    at.dy * (1 - at.dx),
    at.dy * at.dx,
  ];
  const nearest = weights.indexOf(Math.max(...weights));
  const length = (f: PointField) =>
    (f.time === 'step' ? pack.steps.length : pack.days.length) * cells * (f.type === 'i16' ? 2 : 1);
  const fields = fieldsOf(points, pack);
  const expected = fields.reduce((sum, f) => sum + length(f), 0);
  if (expected !== payload.byteLength) {
    throw new Error(
      `Point block size ${payload.byteLength} does not match the manifest (${expected})`,
    );
  }
  const view = new DataView(payload);
  const values = new Map<string, (number | null)[]>();
  let start = 0;

  for (const field of fields) {
    const times = field.time === 'step' ? pack.steps.length : pack.days.length;
    const size = field.type === 'i16' ? 2 : 1;
    const raw = (t: number, cell: number) => {
      const byte = start + (t * cells + cell) * size;
      return size === 2 ? view.getInt16(byte, true) : view.getUint8(byte);
    };
    const series: (number | null)[] = [];
    for (let t = 0; t < times; t++) {
      series.push(
        field.interpolation === 'nearest'
          ? decode(field, raw(t, offsets[nearest]!))
          : bilinear(
              offsets.map((cell) => decode(field, raw(t, cell))),
              weights,
            ),
      );
    }
    values.set(field.id, series);
    start += times * cells * size;
  }
  return { pack, values };
}

function decode(field: PointField, raw: number): number | null {
  return raw === field.nodata ? null : raw * field.scale + field.offset;
}

function bilinear(values: (number | null)[], weights: number[]): number | null {
  let sum = 0;
  let weight = 0;
  values.forEach((v, k) => {
    if (v !== null) {
      sum += v * weights[k]!;
      weight += weights[k]!;
    }
  });
  return weight >= 0.5 ? sum / weight : null;
}

/**
 * PMTiles-csempék nyers bájtjai (a böngésző-oldali gzipet a PMTiles kicsomagolja). Az archívumok
 * fejlécét és könyvtárát, és a kért csempéket a munkamenet idejére megjegyzi.
 */
export class TileFetcher {
  private readonly archives: Archives;
  // ponytail: a munkamenet összes kért csempéje megmarad (pontblokk ~9 kB, csúcscsempe ~1 kB); LRU, ha valaha sok lesz
  private readonly tiles = new Map<string, Promise<ArrayBuffer | undefined>>();

  constructor(urlOf: UrlOf) {
    this.archives = new Archives(urlOf);
  }

  /** `undefined`: nincs ilyen csempe az archívumban. */
  get(path: string, z: number, x: number, y: number): Promise<ArrayBuffer | undefined> {
    const key = `${path}/${z}/${x}/${y}`;
    let tile = this.tiles.get(key);
    if (!tile) {
      tile = this.archives.tile(path, z, x, y);
      tile.catch(() => this.tiles.delete(key)); // hiba után újrapróbálható
      this.tiles.set(key, tile);
    }
    return tile;
  }
}

/** A pontcsomag-archívumok olvasója. */
export class PointReader {
  constructor(private readonly tiles: TileFetcher) {}

  /**
   * A pont minden mezője a `pack` hozzáférési szintjéről: a közös és a tevékenységenkénti csomagok
   * együtt. `null`: a rácson kívül vagy a blokkban nincs szárazföld (tenger).
   * ponytail: minden tevékenység letöltődik (kb. 14 kB egyenként), mert a részletek listája mindet
   * mutatja; ha lassú lesz, a többi elég a részletek nyitásakor
   */
  async at(points: Points, pack: PointPack, lat: number, lon: number): Promise<PointSeries | null> {
    const location = locate(points, lat, lon);
    if (!location) return null;
    const parts = await Promise.all(
      points.packs
        .filter((p) => p.access === pack.access)
        .map(async (p) => {
          const data = await this.tiles.get(p.path, points.zoom, location.x, location.y);
          return data ? [...readPoint(points, p, data, location).values] : [];
        }),
    );
    const values = new Map(parts.flat());
    return values.size ? { pack, values } : null;
  }
}
