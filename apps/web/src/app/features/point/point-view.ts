import type { Manifest } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import type { IndexLayer } from '../map/frames';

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
  /** A napkelte-napnyugtához: a kocka UTC-napja. */
  day: string;
  /** Minden tevékenység indexe a kockára: napi nézetben a napi átlag, órásban az órás index. */
  activities: { id: string; value: number | null }[];
  /** Napi nézetben a kiválasztott tevékenység legjobb ablaka. */
  best: { start: Date; value: number | null } | null;
  /** A kiválasztott tevékenység órás indexe a kocka UTC-napján (a buborék kis görbéje). */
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
): PointView {
  const { pack, values } = series;
  const at = (id: string, k: number) => values.get(id)?.[k] ?? null;
  const day = frame.time.type === 'day' ? frame.time.date : frame.time.valid.slice(0, 10);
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
    const start = Date.parse(`${day}T00:00:00Z`) + (startHour ?? NOON_HOUR) * 3_600_000;
    if (startHour !== null) {
      best = { start: new Date(start), value: at(`${activity}/best_window`, d) };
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
    s.startsWith(day) ? [{ at: new Date(s), value: at(`${activity}/index`, k) }] : [],
  );
  return { premium: false, day, activities, best, hours, why };
}
