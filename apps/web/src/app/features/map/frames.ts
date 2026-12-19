import type { Layer, Manifest } from '@meteojoy/contracts';

export type IndexLayer = Extract<Layer, { kind: 'index' }>;
export type View = IndexLayer['time']['type'];

/** Egy időkocka kulcsa, ez kerül az URL `d` paraméterébe: `2026-12-09` vagy `2026-12-09T12`. */
export const frameKey = (layer: IndexLayer): string =>
  layer.time.type === 'day' ? layer.time.date : layer.time.valid.slice(0, 13);

/** A tevékenység index-rétegei az adott nézetben, időrendben. */
export function framesOf(manifest: Manifest, activity: string, view: View): IndexLayer[] {
  return manifest.layers
    .filter(
      (l): l is IndexLayer => l.kind === 'index' && l.activity === activity && l.time.type === view,
    )
    .sort((a, b) => frameKey(a).localeCompare(frameKey(b)));
}

export interface Blend {
  from: IndexLayer;
  to: IndexLayer;
  /** 0 = csak `from`, 1 = csak `to`; a shader az értékeket keveri, nem a színeket. */
  mix: number;
}

/** A csúszka folytonos pozíciója (0 … n−1) → a két szomszédos kocka és a keverési arány. */
export function blendAt(frames: readonly IndexLayer[], position: number): Blend | undefined {
  if (frames.length === 0) return undefined;
  const p = Math.min(Math.max(position, 0), frames.length - 1);
  const i = Math.floor(p);
  const j = Math.min(i + 1, frames.length - 1);
  return { from: frames[i], to: frames[j], mix: p - i };
}

/** A kulcshoz tartozó kocka indexe; ismeretlen kulcsnál az első kocka. */
export const frameIndex = (frames: readonly IndexLayer[], key: string | undefined): number =>
  Math.max(
    frames.findIndex((f) => frameKey(f) === key),
    0,
  );

/** A kocka ideje órában a naptár első napjának éjfélétől (UTC); a napi kocka a nap közepe. */
export function frameHours(frame: IndexLayer, origin: string): number {
  const time = frame.time.type === 'day' ? `${frame.time.date}T12:00:00Z` : frame.time.valid;
  return (Date.parse(time) - Date.parse(`${origin}T00:00:00Z`)) / 3_600_000;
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
