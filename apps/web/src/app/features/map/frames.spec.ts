import type { Manifest } from '@meteojoy/contracts';
import sample from '../../../../sample-run/free/runs/2026120900/manifest.json';
import {
  blendAt,
  firstOfDay,
  frameDay,
  frameHours,
  frameIndex,
  frameKey,
  framesOf,
  hoursToPosition,
  type IndexLayer,
  positionToHours,
  predictabilityOf,
  rawOf,
  warningOf,
} from './frames';

// a JSON-import típusa szerint a csúcscsomag üres `days` listája `never[]`, ezért nem szűkíthető közvetlenül
const manifest = sample as unknown as Manifest;

describe('frames', () => {
  it('lists the daily and hourly index layers of an activity in time order', () => {
    expect(framesOf(manifest, 'hiking', 'day').map(frameKey)).toEqual(['2026-12-09', '2026-12-10']);
    const hours = framesOf(manifest, 'hiking', 'hour').map(frameKey);
    expect(hours[0]).toBe('2026-12-09T00');
    expect(hours).toEqual([...hours].sort());
    expect(framesOf(manifest, 'cycling', 'day')).toEqual([]);
  });

  it('finds the predictability layer of every frame the ensemble covers', () => {
    const layers = predictabilityOf(manifest, 'hiking');
    for (const frame of framesOf(manifest, 'hiking', 'day')) {
      expect(layers.get(frameKey(frame))).toMatchObject({
        kind: 'predictability',
        time: frame.time,
      });
    }
    expect(predictabilityOf(manifest, 'cycling').size).toBe(0);
  });

  it('finds the thunder layers by frame, and nothing where the run has none', () => {
    const [layer] = framesOf(manifest, 'hiking', 'day');
    const thunder = { ...layer!, kind: 'raw', variable: 'thunder' };
    const layers = rawOf(
      { ...manifest, layers: [layer!, thunder] } as unknown as Manifest,
      'thunder',
    );
    expect([...layers.keys()]).toEqual([frameKey(layer!)]);
  });

  it('finds the warning layers of the activity only', () => {
    const [layer] = framesOf(manifest, 'hiking', 'day');
    const layers = [layer!, { ...layer!, kind: 'warning', activity: 'cycling' }];
    const run = { ...manifest, layers } as unknown as Manifest;
    expect([...warningOf(run, 'cycling').keys()]).toEqual([frameKey(layer!)]);
    expect(warningOf(run, 'hiking').size).toBe(0);
  });

  it('blends the two neighbouring frames of a slider position', () => {
    const days = framesOf(manifest, 'hiking', 'day');
    expect(blendAt(days, 0.25)).toEqual({ from: days[0], to: days[1], mix: 0.25 });
    expect(blendAt(days, 1)).toEqual({ from: days[1], to: days[1], mix: 0 });
    expect(blendAt(days, 7)).toEqual({ from: days[1], to: days[1], mix: 0 });
    expect(blendAt([], 0)).toBeUndefined();
  });

  it('keeps the last free frame until the slider is closer to the premium one', () => {
    const [free, last] = framesOf(manifest, 'hiking', 'day');
    const premium = { ...last!, access: 'premium' } as IndexLayer;
    const days = [free!, last!, premium];
    for (const position of [1, 1.4]) {
      expect(blendAt(days, position)).toEqual({ from: last, to: last, mix: 0 });
    }
    expect(blendAt(days, 1.6)).toEqual({ from: premium, to: premium, mix: 0 });
    expect(blendAt(days, 0.9)).toEqual({ from: free, to: last, mix: 0.9 });
    // feloldva a határon is folytonos
    expect(blendAt(days, 1.25, false)).toEqual({ from: last, to: premium, mix: 0.25 });
  });

  it('finds a frame by its URL key and falls back to the first one', () => {
    const days = framesOf(manifest, 'hiking', 'day');
    expect(frameIndex(days, '2026-12-10')).toBe(1);
    expect(frameIndex(days, 'unknown')).toBe(0);
  });

  it('places frames on the calendar: days at noon, hours at their time', () => {
    const [day0, day1] = framesOf(manifest, 'hiking', 'day');
    expect(frameHours(day0!, '2026-12-09')).toBe(12);
    expect(frameHours(day1!, '2026-12-09')).toBe(36);
    const hour = framesOf(manifest, 'hiking', 'hour').find((f) => frameKey(f) === '2026-12-10T06');
    expect(frameHours(hour!, '2026-12-09', 'UTC')).toBe(30);
    // helyi idő szerint: Budapesten télen 7:00
    expect(frameHours(hour!, '2026-12-09', 'Europe/Budapest')).toBe(31);
  });

  it('assigns hourly frames to local days, so the day turns at local midnight', () => {
    const hour = (valid: string) => ({ time: { type: 'hour', valid } }) as IndexLayer;
    const late = hour('2026-12-09T23:00:00Z'); // Budapesten télen már 12-10 0:00
    expect(frameDay(late, 'UTC')).toBe('2026-12-09');
    expect(frameDay(late, 'Europe/Budapest')).toBe('2026-12-10');
    expect(frameHours(late, '2026-12-09', 'Europe/Budapest')).toBe(24);
    // napválasztáskor a nap első kockája a böngésző időzónájában (a tesztben bármi lehet)
    const hours = framesOf(manifest, 'hiking', 'hour');
    expect(frameDay(hours[firstOfDay(hours, '2026-12-10')]!)).toBe('2026-12-10');
    expect(firstOfDay(hours, '2030-01-01')).toBe(0);
  });

  it('converts between slider positions and calendar hours', () => {
    const hours = [0, 1, 2, 6]; // a lépésköz nőhet (órás, majd 3-6 órás)
    expect(positionToHours(hours, 2.5)).toBe(4);
    expect(hoursToPosition(hours, 4)).toBe(2.5);
    expect(hoursToPosition(hours, -3)).toBe(0);
    expect(hoursToPosition(hours, 99)).toBe(3);
    expect(positionToHours(hours, 9)).toBe(6);
    expect(hoursToPosition([], 5)).toBe(0);
  });
});
