import type { Layer, Manifest } from '@theweatheronmaps/contracts';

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
