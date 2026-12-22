import type { Manifest } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import { localDay } from '../../core/time/local-day';
import { type IndexLayer, frameDay } from '../map/frames';
import { solarElevation } from './sun';

export interface FactorView {
  factor: string;
  /** Részpontszám, 0–1. */
  score: number | null;
  /** A tényező változójának értéke és mértékegysége (pl. 35 km/h). */
  value: number | null;
  unit: string;
}

export interface PointView {
  /** A térkép kockája nincs az ingyenes pontcsomagban (6–15. nap). */
  premium: boolean;
  /** A kocka helyi napja. */
  day: string;
  /** Minden tevékenység indexe a kockára: napi nézetben a napi átlag, órásban az órás index. */
  activities: { id: string; value: number | null }[];
  /** Napi nézetben a kiválasztott tevékenység legjobb ablaka; a vége a manifest `daily` leírójából. */
  best: { start: Date; end: Date | null; value: number | null } | null;
  /** A kiválasztott tevékenység órás indexe a kocka helyi napján (a buborék kis görbéje). */
  hours: { at: Date; value: number | null }[];
  /** A „miért”: a kiválasztott tevékenység részpontszámai, a leggyengébb elöl. */
  why: { at: Date; cutoff: boolean; factors: FactorView[] } | null;
}

const NOON_HOUR = 12;

/** A panel tartalma a pont idősoraiból; a kocka ugyanaz, amit a térkép mutat. */
export function pointView(
  manifest: Manifest,
  series: PointSeries,
  frame: IndexLayer,
  activity: string,
  timeZone?: string,
): PointView {
  const { pack, values } = series;
  const at = (id: string, k: number) => values.get(id)?.[k] ?? null;
  const day = frameDay(frame, timeZone);
  const premium = {
    premium: true,
    day,
    activities: manifest.activities.map((a) => ({ id: a.id, value: null })),
    best: null,
    hours: [],
    why: null,
  };

  let step: number;
  let best: PointView['best'] = null;
  let activities: PointView['activities'];
  if (frame.time.type === 'day') {
    const d = pack.days.indexOf(frame.time.date);
    if (d < 0) return premium;
    activities = manifest.activities.map((a) => ({ id: a.id, value: at(`${a.id}/day_mean`, d) }));
    const startHour = at(`${activity}/best_window_start`, d);
    // a pipeline órája UTC-ben, a napja ugyanaz, mint a helyi napé (lásd core/time)
    const start = Date.parse(`${day}T00:00:00Z`) + (startHour ?? NOON_HOUR) * 3_600_000;
    if (startHour !== null) {
      const length = manifest.activities.find((a) => a.id === activity)?.daily?.best_window_hours;
      best = {
        start: new Date(start),
        end: length ? new Date(start + length * 3_600_000) : null,
        value: at(`${activity}/best_window`, d),
      };
    }
    step = pack.steps.findIndex((s) => Date.parse(s) >= start);
  } else {
    step = pack.steps.indexOf(frame.time.valid);
    if (step < 0) return premium;
    activities = manifest.activities.map((a) => ({ id: a.id, value: at(`${a.id}/index`, step) }));
  }

  const fields = manifest.points?.fields ?? [];
  const unitOf = (variable: string | undefined) =>
    fields.find((f) => f.kind === 'variable' && f.variable === variable)?.unit ?? '';
  const factors = fields
    .filter((f) => f.kind === 'score' && f.activity === activity)
    .map((f) => ({
      factor: f.factor ?? f.id,
      score: at(f.id, step),
      value: f.variable ? at(f.variable, step) : null,
      unit: unitOf(f.variable),
    }))
    .sort((a, b) => (a.score ?? Infinity) - (b.score ?? Infinity));
  const why =
    step < 0
      ? null
      : { at: new Date(pack.steps[step]!), cutoff: at(`${activity}/cutoff`, step) === 1, factors };
  const hours = pack.steps.flatMap((s, k) =>
    localDay(Date.parse(s), timeZone) === day
      ? [{ at: new Date(s), value: at(`${activity}/index`, k) }]
      : [],
  );
  return { premium: false, day, activities, best, hours, why };
}

/**
 * Órás nézetben, nappali tevékenységnél (`daily.hours: daylight`) a pont az időpontban sötétben
 * van: az órás index ott nem értelmes. A határ ugyanaz, mint a pipeline napi értékénél (a nap a
 * horizont alatt), így a buborék azt jelöli éjszakának, amit a napi érték is kihagy.
 */
export function inDarkness(
  manifest: Manifest,
  activity: string,
  frame: IndexLayer,
  point: { lat: number; lon: number },
): boolean {
  if (frame.time.type !== 'hour') return false;
  const daily = manifest.activities.find((a) => a.id === activity)?.daily;
  return (
    daily?.hours === 'daylight' &&
    solarElevation(new Date(frame.time.valid), point.lat, point.lon) <= 0
  );
}
