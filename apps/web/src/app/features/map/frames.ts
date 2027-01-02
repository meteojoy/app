import type { Layer, Manifest } from '@meteojoy/contracts';
import { localDay, wallClock } from '../../core/time/local-day';
import type { RawVariable } from './scales';

export type IndexLayer = Extract<Layer, { kind: 'index' }>;
export type PredictabilityLayer = Extract<Layer, { kind: 'predictability' }>;
export type RawLayer = Extract<Layer, { kind: 'raw' }>;
export type ChangeLayer = Extract<Layer, { kind: 'change' }>;
/** Az index színei helyett látszó rétegek. */
export type ReplacementLayer = RawLayer | ChangeLayer | PredictabilityLayer;
export type WarningLayer = Extract<Layer, { kind: 'warning' }>;
export type View = IndexLayer['time']['type'];

/** Egy időkocka kulcsa, ez kerül az URL `d` paraméterébe: `2026-12-09` vagy `2026-12-09T12`. */
export const frameKey = (layer: Pick<Layer, 'time'>): string =>
  layer.time.type === 'day' ? layer.time.date : layer.time.valid.slice(0, 13);

/** A tevékenység index-rétegei az adott nézetben, időrendben. */
export function framesOf(manifest: Manifest, activity: string, view: View): IndexLayer[] {
  return manifest.layers
    .filter(
      (l): l is IndexLayer => l.kind === 'index' && l.activity === activity && l.time.type === view,
    )
    .sort((a, b) => frameKey(a).localeCompare(frameKey(b)));
}

/**
 * Azok a napok, amelyeken az index az ENS tagjainak mediánja. A részpontszámok és a változók ott is
 * egyetlen futáséi, ezért nem adják ki az indexet.
 */
export const medianDays = (manifest: Manifest, activity: string): ReadonlySet<string> =>
  new Set(
    framesOf(manifest, activity, 'day')
      .filter((l) => l.model === 'ifs-ens')
      .map(frameKey),
  );

/**
 * A napi index változása tegnap óta (pont), a kocka kulcsa szerint. Csak az ingyenes napokra van, és
 * csak ha volt egy nappal korábbi futás.
 */
export function changeOf(manifest: Manifest, activity: string): ReadonlyMap<string, ChangeLayer> {
  return new Map(
    manifest.layers
      .filter((l): l is ChangeLayer => l.kind === 'change' && l.activity === activity)
      .map((l) => [frameKey(l), l]),
  );
}

/** A tevékenység figyelmeztetése (pl. jeges út) a kocka kulcsa szerint; ahol sehol sincs, kimarad. */
export function warningOf(manifest: Manifest, activity: string): ReadonlyMap<string, WarningLayer> {
  return new Map(
    manifest.layers
      .filter((l): l is WarningLayer => l.kind === 'warning' && l.activity === activity)
      .map((l) => [frameKey(l), l]),
  );
}

/** A tevékenység predictability-rétegei (ENS) a kocka kulcsa szerint; a kockának nem mindig van. */
export function predictabilityOf(
  manifest: Manifest,
  activity: string,
): ReadonlyMap<string, PredictabilityLayer> {
  return new Map(
    manifest.layers
      .filter(
        (l): l is PredictabilityLayer => l.kind === 'predictability' && l.activity === activity,
      )
      .map((l) => [frameKey(l), l]),
  );
}

/**
 * Egy tevékenységtől független változó rétegei a kocka kulcsa szerint. Nem minden kockának van:
 * a `thunder` (zivatar esélye) kimarad, ahol a futás területén sehol nincs esély, a `sunshine`
 * (napsütéses órák) pedig csak naponta egy. A nyers időjárás csak az ingyenes napokra van meg.
 */
export function rawOf(
  manifest: Manifest,
  variable: 'thunder' | 'sunshine' | RawVariable,
): ReadonlyMap<string, RawLayer> {
  return new Map(
    manifest.layers
      .filter((l): l is RawLayer => l.kind === 'raw' && l.variable === variable)
      .map((l) => [frameKey(l), l]),
  );
}

export interface Blend<L extends Layer = IndexLayer> {
  from: L;
  to: L;
  /** 0 = csak `from`, 1 = csak `to`; a shader az értékeket keveri, nem a színeket. */
  mix: number;
}

/**
 * A csúszka folytonos pozíciója (0 … n−1) → a két szomszédos kocka és a keverési arány. Amíg a
 * Premium zárva van (`locked`), ingyenes és Premium kocka nem keveredik: ott a közelebbi látszik, így
 * az utolsó ingyenes nap végig kint marad.
 */
export function blendAt(
  frames: readonly IndexLayer[],
  position: number,
  locked = true,
): Blend | undefined {
  if (frames.length === 0) return undefined;
  const p = Math.min(Math.max(position, 0), frames.length - 1);
  const i = Math.floor(p);
  const j = Math.min(i + 1, frames.length - 1);
  if (locked && frames[i].access !== frames[j].access) {
    const nearest = frames[Math.round(p)];
    return { from: nearest, to: nearest, mix: 0 };
  }
  return { from: frames[i], to: frames[j], mix: p - i };
}

/** A kocka helyi naptári napja: napi kockánál a dátuma, órásnál az időpont napja a böngésző időzónájában. */
export const frameDay = (frame: IndexLayer, timeZone?: string): string =>
  frame.time.type === 'day' ? frame.time.date : localDay(Date.parse(frame.time.valid), timeZone);

/** A nap első kockájának indexe (órás nézetben a helyi éjfél utáni első óra); ha nincs, az első kocka. */
export const firstOfDay = (frames: readonly IndexLayer[], day: string): number =>
  Math.max(
    frames.findIndex((f) => frameDay(f) === day),
    0,
  );

/** A kulcshoz tartozó kocka indexe; ismeretlen kulcsnál az első kocka. */
export const frameIndex = (frames: readonly IndexLayer[], key: string | undefined): number =>
  Math.max(
    frames.findIndex((f) => frameKey(f) === key),
    0,
  );

/**
 * A kocka helye a naptáron órában, az első nap helyi éjfélétől; a napi kocka a nap közepe. Helyi
 * falióra szerint számol, így minden nap 24 óra, és a fogantyú helyi éjfélkor lép át a következőre.
 */
export function frameHours(frame: IndexLayer, origin: string, timeZone?: string): number {
  const time =
    frame.time.type === 'day'
      ? Date.parse(`${frame.time.date}T12:00:00Z`)
      : wallClock(Date.parse(frame.time.valid), timeZone);
  return (time - Date.parse(`${origin}T00:00:00Z`)) / 3_600_000;
}

/** Csúszka-pozíció (kockaindex, tört) → óra: a két szomszédos kocka között lineárisan. */
export function positionToHours(hours: readonly number[], position: number): number {
  if (hours.length === 0) return 0;
  const p = Math.min(Math.max(position, 0), hours.length - 1);
  const i = Math.floor(p);
  const j = Math.min(i + 1, hours.length - 1);
  return hours[i]! + (p - i) * (hours[j]! - hours[i]!);
}

/** Óra → csúszka-pozíció; az első kocka előtt és az utolsó után a szélső kocka. */
export function hoursToPosition(hours: readonly number[], at: number): number {
  const last = hours.length - 1;
  if (last < 0 || at <= hours[0]!) return 0;
  if (at >= hours[last]!) return last;
  const j = hours.findIndex((h) => h > at);
  return j - 1 + (at - hours[j - 1]!) / (hours[j]! - hours[j - 1]!);
}
