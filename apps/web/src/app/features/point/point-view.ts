import type { Manifest } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import { localDay, localDayBounds } from '../../core/time/local-day';
import { type IndexLayer, frameDay } from '../map/frames';
import type { RawVariable } from '../map/scales';
import { solarElevation } from './sun';

export interface FactorView {
  factor: string;
  /** Részpontszám, 0–1. */
  score: number | null;
  /** A tényező változójának értéke és mértékegysége (pl. 35 km/h). */
  value: number | null;
  unit: string;
}

/** A napi oszlopok (EPSgram) egy napja; a sáv és a predictability csak az ENS által fedett napon van. */
export interface OutlookDay {
  day: string;
  /** A napi érték (ugyanaz, mint a térkép napi kockáján). */
  value: number | null;
  /** Az ENS 10. és 90. percentilise, a napi értékhez tolva. */
  low: number | null;
  high: number | null;
  /** A tagok hány százaléka ad hasonló indexet. */
  predictability: number | null;
}

export interface PointView {
  /** A térkép kockája nincs az ingyenes pontcsomagban (6–15. nap). */
  premium: boolean;
  /** A kocka helyi napja. */
  day: string;
  /**
   * Minden tevékenység indexe a kockára: napi nézetben a napi átlag, órásban az órás index;
   * `summit`: a csúcsé (`ratedView`).
   */
  activities: { id: string; value: number | null; summit?: boolean }[];
  /** Napi nézetben a kiválasztott tevékenység legjobb ablaka; a vége a manifest `daily` leírójából. */
  best: { start: Date; end: Date | null; value: number | null } | null;
  /** A kiválasztott tevékenység órás indexe a kocka helyi napján (a buborék kis görbéje). */
  hours: { at: Date; value: number | null }[];
  /** A „miért”: a kiválasztott tevékenység részpontszámai, a leggyengébb elöl. */
  why: { at: Date; cutoff: boolean; factors: FactorView[] } | null;
  /** A kiválasztott tevékenység predictability-je a kockára (0–100 %); `null`, ha nincs ENS. */
  predictability: number | null;
  /** A csomag napjai a kiválasztott tevékenység napi értékével és az ENS-sávval. */
  outlook: OutlookDay[];
}

const NOON_HOUR = 12;
const HOUR = 3_600_000;

/** 0 pontos (kerekítve) idősávot nem nevezünk a nap legjobbjának: télen a strandnál mind az. */
export const worthNaming = (value: number | null): boolean => value === null || value >= 0.5;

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
    predictability: null,
    outlook: [],
  };

  let step: number;
  let best: PointView['best'] = null;
  let activities: PointView['activities'];
  let predictability: number | null;
  if (frame.time.type === 'day') {
    const d = pack.days.indexOf(frame.time.date);
    if (d < 0) return premium;
    predictability = at(`${activity}/day_predictability`, d);
    activities = manifest.activities.map((a) => ({ id: a.id, value: at(`${a.id}/day_mean`, d) }));
    const startHour = at(`${activity}/best_window_start`, d);
    // a pipeline órája UTC-ben, a napja ugyanaz, mint a helyi napé (lásd core/time)
    const start = Date.parse(`${day}T00:00:00Z`) + (startHour ?? NOON_HOUR) * 3_600_000;
    const value = at(`${activity}/best_window`, d);
    if (startHour !== null && worthNaming(value)) {
      const length = manifest.activities.find((a) => a.id === activity)?.daily?.best_window_hours;
      best = {
        start: new Date(start),
        end: length ? new Date(start + length * 3_600_000) : null,
        value,
      };
    }
    step = pack.steps.findIndex((s) => Date.parse(s) >= start);
  } else {
    step = pack.steps.indexOf(frame.time.valid);
    if (step < 0) return premium;
    predictability = at(`${activity}/predictability`, step);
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
  const outlook = pack.days.map((d, k) => ({
    day: d,
    value: at(`${activity}/day_mean`, k),
    low: at(`${activity}/day_low`, k),
    high: at(`${activity}/day_high`, k),
    predictability: at(`${activity}/day_predictability`, k),
  }));
  return { premium: false, day, activities, best, hours, why, predictability, outlook };
}

/** Egy nap indexe egy futás szerint. */
export interface DayRevision {
  /** A futás ideje. */
  run: string;
  value: number;
}

/**
 * Hogyan változott a nap indexe: az elmúlt öt nap futásainak napi értéke a pontban, a legrégebbi
 * elöl, a végén a mostani futás (ugyanaz a szám, mint a térkép napi kockáján).
 */
export function dayRevisions(
  manifest: Manifest,
  series: PointSeries,
  activity: string,
  day: string,
): DayRevision[] {
  const d = series.pack.days.indexOf(day);
  const past = (manifest.points?.fields ?? []).filter(
    (f) => f.kind === 'past_day_mean' && f.activity === activity,
  );
  return [...past, { id: `${activity}/day_mean`, run: manifest.run.time }].flatMap(
    ({ id, run }) => {
      const value = series.values.get(id)?.[d];
      return run && value != null ? [{ run, value }] : [];
    },
  );
}

/** Ennyi óránként értendő a futás `thunder` mezője (a pipeline mérési ablaka). */
const THUNDER_HOURS = 3;

/**
 * A zivatar esélye (%) a pontban a kockára. Órás nézetben a lépés értéke (3 órán belül); napi
 * nézetben a nap világos óráiból, ugyanúgy, mint a térkép napi rétege: 1 − Π (1 − p)^(1/3), és
 * mellé a legesélyesebb időpont. `null`, ha a futásban nincs ilyen mező, vagy a nap nem ingyenes.
 */
export function thunderChance(
  series: PointSeries,
  frame: IndexLayer,
  point: { lat: number; lon: number },
  timeZone?: string,
): { value: number; at: Date | null } | null {
  const chances = series.values.get('thunder');
  if (!chances) return null;
  const steps = series.pack.steps.map((s) => Date.parse(s));
  if (frame.time.type === 'hour') {
    const value = chances[steps.indexOf(Date.parse(frame.time.valid))] ?? null;
    return value === null ? null : { value, at: null };
  }
  const day = frameDay(frame, timeZone);
  let quiet = 1;
  let peak: { value: number; at: number } | undefined;
  steps.forEach((step, k) => {
    const value = chances[k];
    if (value == null) return;
    // a lépés értéke az előző lépés óta eltelt órákra szól
    for (let at = (steps[k - 1] ?? step - HOUR) + HOUR; at <= step; at += HOUR) {
      if (localDay(at, timeZone) !== day) continue;
      if (solarElevation(new Date(at), point.lat, point.lon) <= 0) continue;
      quiet *= (1 - value / 100) ** (1 / THUNDER_HOURS);
      if (!peak || value > peak.value) peak = { value, at };
    }
  });
  return peak ? { value: 100 * (1 - quiet), at: new Date(peak.at) } : null;
}

/**
 * Szól-e a tevékenység figyelmeztetése (pl. jeges út) a pontban a kockára. Napi nézetben a napi
 * értékbe számító lépések közül az első és az utolsó, ahol szól; órás nézetben nincs idősáv.
 */
export function warningAt(
  manifest: Manifest,
  series: PointSeries,
  frame: IndexLayer,
  activity: string,
  point: { lat: number; lon: number },
  timeZone?: string,
): { from: Date | null; to: Date | null } | null {
  const flags = series.values.get(`${activity}/warning`);
  if (!flags) return null;
  const steps = series.pack.steps.map((step, k) => ({ k, at: Date.parse(step) }));
  if (frame.time.type === 'hour') {
    const valid = Date.parse(frame.time.valid);
    return steps.some(({ k, at }) => at === valid && flags[k] === 1)
      ? { from: null, to: null }
      : null;
  }
  const day = frameDay(frame, timeZone);
  const counted = series.values.get(`${activity}/counted`);
  const daylight = manifest.activities.find((a) => a.id === activity)?.daily?.hours === 'daylight';
  const today = steps.filter(({ at }) => localDay(at, timeZone) === day);
  const lit = today.filter(({ k, at }) =>
    counted
      ? counted[k] === 1
      : !daylight || solarElevation(new Date(at), point.lat, point.lon) > 0,
  );
  const warned = (lit.length ? lit : today).filter(({ k }) => flags[k] === 1);
  const [first, last] = [warned[0], warned.at(-1)];
  return first && last ? { from: new Date(first.at), to: new Date(last.at) } : null;
}

/** A figyelmeztetés sora: `Jeges út lehet (07:00–10:00)`, órás nézetben csak a szöveg. */
export function warningLine(
  text: string,
  { from, to }: { from: Date | null; to: Date | null },
  clock: (at: Date) => string,
): string {
  if (!from || !to) return text;
  const [first, last] = [clock(from), clock(to)];
  return `${text} (${first === last ? first : `${first}–${last}`})`;
}

/** Ennél alacsonyabb napállásnál (fok) a napfénymérők sem jeleznek napsütést. */
const SUNSHINE_FROM = 3;
const SUNSHINE_SAMPLE = 10 * 60_000;

/**
 * A napsütéses órák becslése a pontban egy helyi napra: a világos időből annyi, amennyit a felhőzet
 * szabadon hagy (a két lépés között lineárisan). Állomásokon mérve napi 1–2 óra a hibája, ezért
 * csak egész órára kerekítve írjuk ki (pipeline: docs/spikes/2026-12-napfenytartam.md). `null`, ha
 * a csomag nem fedi le az egész világos időt.
 */
export function sunshineHours(
  series: PointSeries,
  day: string,
  point: { lat: number; lon: number },
  timeZone?: string,
): number | null {
  const cloud = series.values.get('cloud');
  if (!cloud) return null;
  const steps = series.pack.steps.map((s) => Date.parse(s));
  const [start, end] = localDayBounds(day, timeZone);
  let clear = 0;
  for (let at = start + SUNSHINE_SAMPLE / 2; at < end; at += SUNSHINE_SAMPLE) {
    if (solarElevation(new Date(at), point.lat, point.lon) <= SUNSHINE_FROM) continue;
    const k = steps.findIndex((step) => step >= at);
    const [before, after] = [cloud[k - 1], cloud[k]];
    if (before == null || after == null) return null;
    const weight = (at - steps[k - 1]!) / (steps[k]! - steps[k - 1]!);
    clear += 1 - (before + weight * (after - before)) / 100;
  }
  return (clear * SUNSHINE_SAMPLE) / HOUR;
}

/** Az előző lépés óta eltelt időre szóló változók; a többi pillanatnyi érték. */
const INTERVALS: ReadonlySet<RawVariable> = new Set(['precip', 'gust10m']);

/**
 * A térkép nyers rétegének értéke a pontban a kockára, a pontcsomagból: órás nézetben a lépésé,
 * napi nézetben az UTC-nap 24 órájából ugyanúgy, mint a pipeline napi rétege (`RAW_LAYERS`).
 * ponytail: az utolsó ingyenes nap végén a következő lépés már a Premium csomagé, ezért ott a nap
 * utolsó két órája kimarad
 */
export function rawValue(
  series: PointSeries,
  frame: Pick<IndexLayer, 'time'>,
  variable: RawVariable,
): number | null {
  const values = series.values.get(variable);
  if (!values) return null;
  const steps = series.pack.steps.map((s) => Date.parse(s));
  const at = (time: number): number | null => {
    const next = steps.findIndex((step) => step >= time);
    if (next < 0 || time < steps[0]!) return null;
    const k = Math.max(next, 1); // mint a pipeline `hourly`-ja: a 0. óra is az első két lépés közé esik
    const [before, after] = [values[k - 1], values[k]];
    if (INTERVALS.has(variable)) return after ?? null;
    if (before == null || after == null) return null;
    return before + ((time - steps[k - 1]!) / (steps[k]! - steps[k - 1]!)) * (after - before);
  };
  if (frame.time.type === 'hour') return at(Date.parse(frame.time.valid));
  const start = Date.parse(`${frame.time.date}T00:00:00Z`);
  const hours = Array.from({ length: 24 }, (_, h) => at(start + h * HOUR)).filter(
    (v) => v !== null,
  );
  if (!hours.length) return null;
  const sum = hours.reduce((a, b) => a + b, 0);
  if (variable === 'precip') return sum;
  return variable === 'cloud' ? sum / hours.length : Math.max(...hours);
}

/** Egy nap két modellben: a térképé (`shown`) és a másiké. */
export interface ModelDay {
  shown: string;
  other: string;
  /** Az index (`index`), majd a változók a pipeline sorrendjében. */
  rows: { id: string; unit: string; shown: number; other: number }[];
}

/** A nap indexe és fő változói a két modellben; `null`, ha a napra csak egy van (`other_model`). */
export function modelDay(
  manifest: Manifest,
  series: PointSeries,
  activity: string,
  day: string,
): ModelDay | null {
  const d = series.pack.days.indexOf(day);
  const fields = (manifest.points?.fields ?? []).filter(
    (f) => f.kind === 'other_model' && (f.variable || f.activity === activity),
  );
  const rows = fields.flatMap((f) => {
    const shown = f.variable
      ? rawValue(series, { time: { type: 'day', date: day } }, f.variable as RawVariable)
      : series.values.get(`${activity}/day_mean`)?.[d];
    const other = series.values.get(f.id)?.[d];
    return shown == null || other == null
      ? []
      : [{ id: f.variable ?? 'index', unit: f.unit, shown, other }];
  });
  rows.sort((a, b) => Number(b.id === 'index') - Number(a.id === 'index'));
  const layer = manifest.layers.find(
    (l) =>
      l.kind === 'index' && l.activity === activity && l.time.type === 'day' && l.time.date === day,
  );
  const other = fields[0]?.model;
  return layer && other && rows.length ? { shown: layer.model, other, rows } : null;
}

/**
 * „Mikor induljak?”: a nap legjobb, `length` órás összefüggő ablaka az órás indexből, egész órás
 * indulással. A pipeline napi ablakának általánosítása: nappali tevékenységnél csak világos óra
 * számít, a lépések között lineárisan. `after` előtt már nem lehet indulni. `null`: nincs ennyi óra.
 */
export function bestStart(
  manifest: Manifest,
  series: PointSeries,
  activity: string,
  day: string,
  length: number,
  point: { lat: number; lon: number },
  after: number,
  timeZone?: string,
): { start: Date; end: Date; value: number } | null {
  const index = series.values.get(`${activity}/index`);
  if (!index) return null;
  const steps = series.pack.steps.map((s) => Date.parse(s));
  const valueAt = (at: number) => {
    const k = steps.findIndex((step) => step >= at);
    const next = index[k];
    if (next == null || steps[k] === at) return next ?? null;
    const previous = index[k - 1];
    if (previous == null) return null;
    return previous + ((at - steps[k - 1]!) / (steps[k]! - steps[k - 1]!)) * (next - previous);
  };
  const [midnight, end] = localDayBounds(day, timeZone);
  const hours: { at: number; light: boolean }[] = [];
  for (let at = midnight; at < end; at += HOUR) {
    hours.push({ at, light: solarElevation(new Date(at), point.lat, point.lon) > 0 });
  }
  const daylight = manifest.activities.find((a) => a.id === activity)?.daily?.hours === 'daylight';
  // sarki éjszakában minden óra számít, ahogy a pipeline napi értékében
  const anyHour = !daylight || hours.every((h) => !h.light);
  const values = hours.map((h) => (anyHour || h.light ? valueAt(h.at) : null));
  let best: { start: Date; end: Date; value: number } | null = null;
  for (let k = 0; k + length <= hours.length; k++) {
    const { at } = hours[k]!;
    const window = values.slice(k, k + length).filter((v) => v !== null);
    if (at < after || window.length < length) continue;
    const value = window.reduce((sum, v) => sum + v, 0) / length;
    if (!best || value > best.value) {
      best = { start: new Date(at), end: new Date(at + length * HOUR), value };
    }
  }
  return best;
}

/**
 * Órás nézetben, nappali tevékenységnél (`daily.hours: daylight`) a pont az időpontban sötétben
 * van: az órás index ott nem értelmes. A határ ugyanaz, mint a pipeline napi értékénél (a nap a
 * horizont alatt), így a buborék azt jelöli éjszakának, amit a napi érték is kihagy.
 */
export function inDarkness(
  manifest: Manifest,
  activity: string,
  frame: Pick<IndexLayer, 'time'>,
  point: { lat: number; lon: number },
): boolean {
  if (frame.time.type !== 'hour') return false;
  const daily = manifest.activities.find((a) => a.id === activity)?.daily;
  return (
    daily?.hours === 'daylight' &&
    solarElevation(new Date(frame.time.valid), point.lat, point.lon) <= 0
  );
}

/** Értékelés az index ötödei szerint (a jelmagyarázat színsávjaihoz igazodva). */
export const verdict = (value: number) => Math.min(4, Math.max(0, Math.floor(value / 20)));
