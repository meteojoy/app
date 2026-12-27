/** Nyugat, dél, kelet, észak, fokban. */
export type Bounds = readonly [number, number, number, number];

/** A nézetnek legalább ekkora része esik a régióba, amikor a térkép felajánlja a részletes réteget. */
export const DETAIL_SHARE = 0.5;

/** A nézet hányad része esik a régióba (0–1); a kijelző méretétől és a zoomtól függetlenül. */
export function viewShare(view: Bounds, region: Bounds): number {
  const overlap = (low: number, high: number) =>
    Math.max(0, Math.min(view[high]!, region[high]!) - Math.max(view[low]!, region[low]!)) /
    (view[high]! - view[low]!);
  return overlap(0, 2) * overlap(1, 3);
}

export const contains = ([west, south, east, north]: Bounds, p: { lat: number; lon: number }) =>
  p.lon >= west && p.lon <= east && p.lat >= south && p.lat <= north;

/** A téglalap egy Web Mercator-csempe koordinátáiban: bal, felső, jobb, alsó (0–1 a csempe). */
export function tileClip(
  [west, south, east, north]: Bounds,
  x: number,
  y: number,
  z: number,
): [number, number, number, number] {
  const n = 2 ** z;
  const u = (lon: number) => ((lon + 180) / 360) * n - x;
  const v = (lat: number) =>
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n - y;
  return [u(west), v(north), u(east), v(south)];
}
