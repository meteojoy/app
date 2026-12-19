import type { PointField, PointPack, Points } from '@meteojoy/contracts';
import { PMTiles } from 'pmtiles';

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
  const expected = points.fields.reduce((sum, f) => sum + length(f), 0);
  if (expected !== payload.byteLength) {
    throw new Error(
      `Point block size ${payload.byteLength} does not match the manifest (${expected})`,
    );
  }
  const view = new DataView(payload);
  const values = new Map<string, (number | null)[]>();
  let start = 0;

  for (const field of points.fields) {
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

/** A pontcsomag-archívumok olvasója; a PMTiles-fejlécet és -könyvtárat archívumonként gyorsítótárazza. */
export class PointReader {
  private readonly archives = new Map<string, PMTiles>();
  // ponytail: a munkamenet összes kért blokkja megmarad (~9 kB/blokk); LRU, ha valaha sok lesz
  private readonly blocks = new Map<string, Promise<ArrayBuffer | undefined>>();

  constructor(private readonly baseUrl: string) {}

  /** `null`: a rácson kívül vagy a blokkban nincs szárazföld (tenger). */
  async at(points: Points, pack: PointPack, lat: number, lon: number): Promise<PointSeries | null> {
    const location = locate(points, lat, lon);
    if (!location) return null;
    let archive = this.archives.get(pack.path);
    if (!archive) {
      archive = new PMTiles(this.baseUrl + pack.path);
      this.archives.set(pack.path, archive);
    }
    const key = `${pack.path}/${location.x}/${location.y}`;
    let block = this.blocks.get(key);
    if (!block) {
      block = archive.getZxy(points.zoom, location.x, location.y).then((t) => t?.data);
      block.catch(() => this.blocks.delete(key)); // hiba után újrapróbálható
      this.blocks.set(key, block);
    }
    const data = await block;
    return data ? readPoint(points, pack, data, location) : null;
  }
}
