import type { Manifest } from '@theweatheronmaps/contracts';
import sample from '../../../../sample-run/free/runs/2026120900/manifest.json';
import { blendAt, frameIndex, frameKey, framesOf } from './frames';

const manifest = sample as Manifest;

describe('frames', () => {
  it('lists the daily and hourly index layers of an activity in time order', () => {
    expect(framesOf(manifest, 'hiking', 'day').map(frameKey)).toEqual(['2026-12-09', '2026-12-10']);
    const hours = framesOf(manifest, 'hiking', 'hour').map(frameKey);
    expect(hours[0]).toBe('2026-12-09T00');
    expect(hours).toEqual([...hours].sort());
    expect(framesOf(manifest, 'cycling', 'day')).toEqual([]);
  });

  it('blends the two neighbouring frames of a slider position', () => {
    const days = framesOf(manifest, 'hiking', 'day');
    expect(blendAt(days, 0.25)).toEqual({ from: days[0], to: days[1], mix: 0.25 });
    expect(blendAt(days, 1)).toEqual({ from: days[1], to: days[1], mix: 0 });
    expect(blendAt(days, 7)).toEqual({ from: days[1], to: days[1], mix: 0 });
    expect(blendAt([], 0)).toBeUndefined();
  });

  it('finds a frame by its URL key and falls back to the first one', () => {
    const days = framesOf(manifest, 'hiking', 'day');
    expect(frameIndex(days, '2026-12-10')).toBe(1);
    expect(frameIndex(days, 'unknown')).toBe(0);
  });
});
