import type { PeakTile, Peaks, PointPack } from '@meteojoy/contracts';
import type { TileFetcher } from './points';

/** Egy csúcs a csúcscsempéből: hely, magasság, a három szint és a mezők idősorai. */
export type PeakForecast = PeakTile['peaks'][number];

/** A pár a listán és a csomag, amelyből jön (a tömbök a csomag `steps` listáját követik). */
export interface PeakSeries {
  pack: PointPack;
  peak: PeakForecast;
}

/** A kattintott pont: a csúcsrétegről a magassággal, a keresőből vagy az URL-ből nélküle. */
export interface PeakQuery {
  lat: number;
  lon: number;
  elevation?: number;
}

/**
 * Párosítás (ADR-0010): a legközelebbi listás csúcs 200 m-en belül, és ha a kattintott csúcsnak van
 * magassága, legfeljebb 20 m eltéréssel. A listás csúcsok legalább 1 km-re vannak egymástól.
 */
const MATCH_M = 200;
const MATCH_ELEVATION_M = 20;
const M_PER_DEGREE = 111_320;
const RAD = Math.PI / 180;

/** A Web Mercator-csempe, amelyben a pont van (ugyanígy, mint a pipeline `tile_ids`-a). */
export function tileOf(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom;
  return {
    x: Math.floor(((lon + 180) / 360) * n),
    y: Math.floor(((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * n),
  };
}

/**
 * A pont körüli 200 m-es doboz csempéi, általában egy: a kattintás három tizedesre kerekített
 * helye csempehatáron túl is lehet a csúcstól.
 */
export function tilesAround(lat: number, lon: number, zoom: number): { x: number; y: number }[] {
  const dLat = MATCH_M / M_PER_DEGREE;
  const dLon = dLat / Math.cos(lat * RAD);
  const tiles = new Map<string, { x: number; y: number }>();
  for (const a of [lat - dLat, lat + dLat]) {
    for (const o of [lon - dLon, lon + dLon]) {
      const tile = tileOf(a, o, zoom);
      tiles.set(`${tile.x}/${tile.y}`, tile);
    }
  }
  return [...tiles.values()];
}

/** A kattintott ponthoz tartozó listás csúcs; `null`, ha nincs. */
export function match(peaks: readonly PeakForecast[], query: PeakQuery): PeakForecast | null {
  let best: PeakForecast | null = null;
  let bestDistance = MATCH_M;
  for (const peak of peaks) {
    const elevation = query.elevation;
    if (elevation !== undefined && Math.abs(peak.elevation - elevation) > MATCH_ELEVATION_M) {
      continue;
    }
    const dy = (peak.lat - query.lat) * M_PER_DEGREE;
    const dx = (peak.lon - query.lon) * M_PER_DEGREE * Math.cos(query.lat * RAD);
    const distance = Math.hypot(dx, dy);
    if (distance <= bestDistance) {
      best = peak;
      bestDistance = distance;
    }
  }
  return best;
}

/** A csúcscsomag olvasója (ADR-0010): a pont körüli z12-es csempék, bennük a párja. */
export class PeakReader {
  private readonly decoder = new TextDecoder();

  constructor(private readonly tiles: TileFetcher) {}

  /** `null`: a pont közelében nincs listás csúcs. */
  async at(peaks: Peaks, pack: PointPack, query: PeakQuery): Promise<PeakSeries | null> {
    const found = await Promise.all(
      tilesAround(query.lat, query.lon, peaks.zoom).map(async ({ x, y }) => {
        const data = await this.tiles.get(pack.path, peaks.zoom, x, y);
        // a pipeline publikálás előtt a séma ellen validál (lásd run.service `checked`)
        return data ? (JSON.parse(this.decoder.decode(data)) as PeakTile).peaks : [];
      }),
    );
    const peak = match(found.flat(), query);
    return peak && { pack, peak };
  }
}
