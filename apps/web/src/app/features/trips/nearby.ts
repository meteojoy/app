import type { MountainDays, MountainIndex } from '@meteojoy/contracts';

const KM_PER_DEGREE = 111.2;

/** Egy hegyvidék a kiindulóponttól mért távolságával; a napi értékek az első mutatott naptól. */
export interface NearbyRange extends MountainDays {
  id: string;
  /** Légvonalban, a hegyvidék közepéig. */
  km: number;
}

/**
 * A kiindulóponttól legfeljebb `radius` km-re lévő hegyvidékek, a `skip` első nap nélkül (a futás
 * napja éjfél után már tegnap).
 */
export function rangesAround(
  index: MountainIndex,
  from: { lat: number; lon: number },
  radius: number,
  skip = 0,
): NearbyRange[] {
  return Object.entries(index.mountains)
    .map(([id, range]) => ({
      ...range,
      id,
      km: distance(from, range),
      index: range.index.slice(skip),
      best: range.best.slice(skip),
      predictability: range.predictability?.slice(skip),
    }))
    .filter((range) => range.km <= radius);
}

/** A nap rangsora: elöl a legjobb index, egyenlőségnél a közelebbi; az érték nélküli a végén. */
export function rankOn(ranges: readonly NearbyRange[], day: number): NearbyRange[] {
  const value = (range: NearbyRange) => range.index[day] ?? -1;
  return [...ranges].sort((a, b) => value(b) - value(a) || a.km - b.km);
}

/** Egyenlő szögű közelítés: néhány száz km-en a hibája 1% alatt van. */
function distance(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const scale = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(a.lat - b.lat, (a.lon - b.lon) * scale) * KM_PER_DEGREE;
}
