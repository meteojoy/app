import type { Manifest, PointField } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import type { IndexLayer } from '../map/frames';
import { frameBreakdown, indexLosses } from './breakdown-view';

const score = (factor: string) =>
  ({ id: `hiking/score/${factor}`, kind: 'score', activity: 'hiking', factor }) as PointField;
const manifest = {
  activities: [{ id: 'hiking', daily: { hours: 'daylight', best_window_hours: 4 } }],
  points: { fields: [score('temperature'), score('gust')] },
} as unknown as Manifest;

const BUDAPEST = { lat: 47.5, lon: 19.05 };
const SVALBARD = { lat: 78.2, lon: 15.6 };

/** 03, 09, 12 és 15 UTC: Budapesten decemberben az első sötét, a 15 órás már napnyugta utáni. */
const series = (dayMean = 15, changes: Record<string, (number | null)[]> = {}): PointSeries => ({
  pack: {
    access: 'free',
    path: '',
    steps: ['03', '09', '12', '15'].map((h) => `2026-12-09T${h}:00:00Z`),
    days: ['2026-12-09'],
  },
  values: new Map<string, (number | null)[]>([
    ['hiking/index', [1, 25, 5, 1]],
    ['hiking/score/temperature', [0.01, 0.5, 0.5, 0.01]],
    ['hiking/score/gust', [1, 0.5, 1, 1]],
    ['hiking/cutoff', [0, 0, 1, 0]],
    ['hiking/day_mean', [dayMean]],
    ...Object.entries(changes),
  ]),
});
const day = { time: { type: 'day', date: '2026-12-09' } } as IndexLayer;
const hour = (h: string) =>
  ({ time: { type: 'hour', valid: `2026-12-09T${h}:00:00Z` } }) as IndexLayer;

const at = (frame: IndexLayer, point = BUDAPEST, data = series()) =>
  frameBreakdown(indexLosses(manifest, data, 'hiking', point, 'UTC'), data, frame, 'hiking');

describe('index breakdown', () => {
  it('splits the loss of an hour by the logarithm of the scores', () => {
    // két egyforma tényező: a 75 pont fele-fele, kerekítve is pontosan 75
    const { points, value } = at(hour('09'))!;
    expect(value).toBe(25);
    expect([...points].sort()).toEqual([0, 37, 38]);
  });

  it('counts a cutoff as an item of its own', () => {
    // 0,5 · 0,1: a kizárás ln 0,1 / ln 0,05 = 77%-ot visz a 95 pontból
    expect(at(hour('12'))!.points).toEqual([22, 0, 73]);
    expect(at(hour('12'))!.worst.item).toBe(2);
  });

  it('adds up to the daily value of the map from the daylight hours', () => {
    const { points, worst } = at(day)!;
    expect(points.reduce((a, b) => a + b)).toBe(85);
    expect(worst).toMatchObject({ item: 2, step: { k: 2 } });
  });

  it('gives nothing for an hour in the dark, but uses every hour of a polar night', () => {
    expect(at(hour('03'))).toBeNull();
    expect(at(hour('03'), SVALBARD)!.points).toEqual([99, 0, 0]);
  });

  it('survives a zero score and an ideal hour', () => {
    const data = series(50, {
      'hiking/index': [null, 0, 100, null],
      'hiking/score/temperature': [null, 0, 1, null],
      'hiking/score/gust': [null, 1, 1, null],
      'hiking/cutoff': [0, 0, 0, 0],
    });
    expect(at(hour('09'), BUDAPEST, data)!.points).toEqual([100, 0, 0]);
    expect(at(hour('12'), BUDAPEST, data)!.points).toEqual([0, 0, 0]);
    expect(at(day, BUDAPEST, data)!.points).toEqual([50, 0, 0]);
  });
});
