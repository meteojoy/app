// A térkép képének független, CPU-s referenciája a golden pixel tesztekhez: a minta-futás
// PMTiles-csempéiből kiszámolja egy pont indexét (a shaderrel azonos mintavétellel), és a
// design tokenekből a várt színt.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { PMTiles, type RangeResponse, type Source } from 'pmtiles';

const WEB = join(__dirname, '..');
export const SAMPLE = join(WEB, 'sample-run');

export interface Image {
  width: number;
  height: number;
  channels: number;
  data: Uint8Array;
}

/** 8 bites, nem váltottsoros PNG dekódolása (szürke, RGB, RGBA). */
export function decodePng(png: Uint8Array): Image {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat: Uint8Array[] = [];
  for (let at = 8; at < png.length;) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      if (body[8] !== 8 || body[12] !== 0) throw new Error('Only 8-bit non-interlaced PNG');
      channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[body[9]] ?? 0;
    } else if (type === 'IDAT') {
      idat.push(body);
    }
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const data = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? data[y * stride + i - channels] : 0;
      const b = y > 0 ? data[(y - 1) * stride + i] : 0;
      const c = y > 0 && i >= channels ? data[(y - 1) * stride + i - channels] : 0;
      const p = a + b - c;
      const paeth =
        Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
          ? a
          : Math.abs(p - b) <= Math.abs(p - c)
            ? b
            : c;
      const predictor = [0, a, b, (a + b) >> 1, paeth][filter];
      data[y * stride + i] = (line[i] + predictor) & 0xff;
    }
  }
  return { width, height, channels, data };
}

export class FileSource implements Source {
  private file?: Promise<Buffer<ArrayBuffer>>;
  constructor(private readonly path: string) {}
  getKey(): string {
    return this.path;
  }
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const file = await (this.file ??= readFile(this.path));
    return { data: file.buffer.slice(file.byteOffset + offset, file.byteOffset + offset + length) };
  }
}

/** Egy index-réteg értéke egy pontban: z = max_zoom csempe, bilineáris mintavétel a nodata kihagyásával. */
export async function indexAt(layerPath: string, lon: number, lat: number, z = 4): Promise<number> {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const phi = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * n;
  const archive = new PMTiles(new FileSource(join(SAMPLE, layerPath)));
  const tile = await archive.getZxy(z, Math.floor(x), Math.floor(y));
  if (!tile) throw new Error(`No tile at ${lon}, ${lat}`);
  const image = decodePng(new Uint8Array(tile.data));
  const px = (x - Math.floor(x)) * 256;
  const py = (y - Math.floor(y)) * 256;
  const [i, j] = [Math.min(Math.floor(px), 255), Math.min(Math.floor(py), 255)];
  const [fx, fy] = [px - i, py - j];
  let sum = 0;
  let weight = 0;
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const raw = image.data[(j + dy) * image.width + i + dx];
    const w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
    if (raw !== 255) {
      sum += raw * w;
      weight += w;
    }
  }
  if (weight < 0.5) throw new Error(`No data at ${lon}, ${lat}`);
  return sum / weight;
}

/** A színskála (`--mj-index-*` tokenek) színe egy indexértékre, a 256 elemű textúra szerint. */
export const indexColor = (value: number) => rampColor('index', value, [0, 25, 50, 75, 100]);

/** Egy színskála világos témájú színe; a `scale` az öt token értéke, növekvő sorrendben. */
export async function rampColor(
  ramp: string,
  value: number,
  scale: readonly number[],
): Promise<[number, number, number]> {
  const tokens = await readFile(join(WEB, 'src/styles/_tokens.scss'), 'utf8');
  const [from, to] = [scale[0], scale[scale.length - 1]];
  const token = new RegExp(`--mj-${ramp}-\\d+: (?:light-dark\\()?#([0-9a-f]{6})`, 'g');
  const stops = [...tokens.matchAll(token)].map(([, hex], i) => ({
    at: (scale[i] - from) / (to - from),
    rgb: [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16)),
  }));
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  const x = (t * 255 + 0.5) / 256; // a textúra texelközepei
  const k = Math.max(stops.findIndex((s) => s.at >= x) - 1, 0);
  const [a, b] = [stops[k], stops[k + 1]];
  const f = (x - a.at) / (b.at - a.at);
  return a.rgb.map((c, i) => c + (b.rgb[i] - c) * f) as [number, number, number];
}

/** A képernyőn látszó szín: a réteg átlátszósága fehér háttér fölött. */
export const overWhite = (rgb: readonly number[], opacity: number) =>
  rgb.map((c) => c * opacity + 255 * (1 - opacity));

/** Egy földrajzi pont pixelhelye a térkép-elemen belül (MapLibre: 512 px-es világcsempe). */
export function project(
  lon: number,
  lat: number,
  view: { lon: number; lat: number; z: number; width: number; height: number },
): [number, number] {
  const world = 512 * 2 ** view.z;
  const mx = (l: number) => ((l + 180) / 360) * world;
  const my = (p: number) => {
    const phi = (p * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * world;
  };
  return [
    Math.round(mx(lon) - mx(view.lon) + view.width / 2),
    Math.round(my(lat) - my(view.lat) + view.height / 2),
  ];
}
