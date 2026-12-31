import type { PointSeries } from '../../core/data/points';
import { localDayBounds } from '../../core/time/local-day';
import { solarElevation } from './sun';

const SAMPLE = 10 * 60_000;
/** Ennél gyengébb derült sugárzásnál (W/m², alacsony nap) a felhő aránya már nem mérhető. */
const RATIO_FROM = 50;

export type UvLevel = 'low' | 'moderate' | 'high' | 'very_high' | 'extreme';

/** A WHO fokozatai az egészre kerekített indexhez. */
export function uvLevel(index: number): UvLevel {
  if (index < 3) return 'low';
  if (index < 6) return 'moderate';
  if (index < 8) return 'high';
  return index < 11 ? 'very_high' : 'extreme';
}

/** A derült égbolt globálsugárzása, W/m² (Haurwitz 1945; ugyanaz, mint a pipeline sun.py-jában). */
const clearSky = (sin: number) => (sin > 0 ? 1098 * sin * Math.exp(-0.057 / sin) : 0);

/** A derült égbolt UV-indexe a napállásból, az ózonoszlop klímaátlagából és a magasságból (m). */
function clearUv(sin: number, time: number, lat: number, elevation: number): number {
  const day = (time - Date.UTC(new Date(time).getUTCFullYear(), 0, 1)) / 86_400_000 + 1;
  const north = Math.sin((lat * Math.PI) / 180) ** 2;
  const season = Math.cos((2 * Math.PI * (day - 97)) / 365);
  const ozone = 299 + 53.1 * north + (10.4 + 52.4 * north) * season;
  return 11.12 * sin ** 2.62 * (ozone / 300) ** -1.23 * (1 + (0.053 * elevation) / 1000);
}

/**
 * Egy helyi nap legnagyobb UV-indexe a pontban, a csomag napsugárzásából: a derült ég értéke,
 * csökkentve a felhő hatásával. Az állandók mérésekhez illesztettek; ahol legalább 3 volt a mért
 * érték, ott az átlagos hiba fél egység (pipeline: docs/spikes/2026-12-uv.md), ezért csak egészre
 * kerekítve írjuk ki. `null`, ha a csomag nem fedi le az egész világos időt.
 */
export function uvMax(
  series: PointSeries,
  day: string,
  point: { lat: number; lon: number; elevation?: number },
  timeZone?: string,
): number | null {
  const radiation = series.values.get('radiation');
  if (!radiation) return null;
  const sine = (at: number) =>
    Math.sin((solarElevation(new Date(at), point.lat, point.lon) * Math.PI) / 180);
  const steps = series.pack.steps.map((s) => Date.parse(s));
  // a derült sugárzás mekkora része ér le a lépésekben; éjjel és alacsony napnál `null`
  const share = steps.map((at, k) => {
    const [clear, got] = [clearSky(sine(at)), radiation[k]];
    return clear < RATIO_FROM || got == null ? null : Math.min(got / clear, 1);
  });
  const [start, end] = localDayBounds(day, timeZone);
  let max = 0;
  for (let at = start + SAMPLE / 2; at < end; at += SAMPLE) {
    const sin = sine(at);
    if (sin <= 0) continue;
    const k = steps.findIndex((step) => step >= at);
    if (radiation[k - 1] == null || radiation[k] == null) return null;
    const [before, after] = [share[k - 1] ?? share[k], share[k] ?? share[k - 1]];
    if (before == null || after == null) continue; // a nap végig alacsonyan jár
    const weight = (at - steps[k - 1]!) / (steps[k]! - steps[k - 1]!);
    const cloud = (before + weight * (after - before)) ** 0.24;
    max = Math.max(max, clearUv(sin, at, point.lat, point.elevation ?? 0) * cloud);
  }
  return max;
}
