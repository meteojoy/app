import type { Manifest, PointField } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import type { IndexLayer } from '../map/frames';
import { type LossStep, breakdown, frameBreakdown, indexLosses, reasons } from './breakdown-view';

const score = (factor: string) =>
  ({ id: `hiking/score/${factor}`, kind: 'score', activity: 'hiking', factor }) as PointField;
const manifest = {
  activities: [{ id: 'hiking', daily: { hours: 'daylight', best_window_hours: 4 } }],
  points: { fields: [score('temperature'), score('gust')] },
  layers: [],
} as unknown as Manifest;
/** Ugyanaz, de a nap indexe az ENS tagjainak mediánja. */
const ofMembers = {
  ...manifest,
  layers: [
    {
      kind: 'index',
      activity: 'hiking',
      model: 'ifs-ens',
      time: { type: 'day', date: '2026-12-09' },
    },
  ],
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

const at = (frame: IndexLayer, point = BUDAPEST, data = series(), run = manifest) =>
  frameBreakdown(indexLosses(run, data, 'hiking', point, 'UTC'), data, frame, 'hiking');

describe('index breakdown', () => {
  it('splits the loss of an hour by the logarithm of the scores', () => {
    // két egyforma tényező: a 75 pont fele-fele, kerekítve is pontosan 75
    const { points, value } = at(hour('09'))!;
    expect(value).toBe(25);
    expect([...points].sort()).toEqual([0, 37, 38]);
  });

  it('explains the day from the steps that the run marks as counted, if there is any', () => {
    const steps = (counted: number[]) =>
      at(day, BUDAPEST, series(15, { 'hiking/counted': counted }))!.steps.map((s) => s.k);
    expect(steps([0, 0, 1, 0])).toEqual([2]);
    expect(steps([0, 0, 0, 0])).toEqual([1, 2]);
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

  it('names what holds the index back and in which part of the day', () => {
    // óránként a két tényező és a kizárás vesztesége
    const steps = (...losses: number[][]) =>
      losses.map((l, k) => ({
        k,
        at: k,
        day: '',
        index: 100 - l[0]! - l[1]!,
        median: false,
        losses: [...l, 0],
      }));
    const told = (...losses: number[][]) => {
      const hours: LossStep[] = steps(...losses);
      const mean = hours.reduce((a, s) => a + s.index, 0) / hours.length;
      return reasons(breakdown(hours, mean)).map((r) => [r.item, r.when, r.from, r.to]);
    };
    // a második tényező a nagyobb; 10 pont a 40 felénél kevesebb, ezért nem része a sávnak
    expect(told([20, 0], [20, 10], [20, 40], [20, 30])).toEqual([
      [0, 'all', 0, 3],
      [1, 'from', 2, 3],
    ]);
    expect(told([0, 40], [0, 30], [0, 0])).toEqual([[1, 'until', 0, 1]]);
    expect(told([0, 0], [0, 30], [0, 40], [0, 0])).toEqual([[1, 'between', 1, 2]]);
    expect(told([0, 0], [0, 40], [0, 0])).toEqual([[1, 'at', 1, 1]]);
    expect(told([30, 4])).toEqual([[0, null, 0, 0]]); // egyetlen óra; a 4 pont nem említésre méltó
    expect(told([2, 3], [1, 0])).toEqual([]);
  });

  it('keeps the factors to their own run where the index is the median of the members', () => {
    // 09 UTC: a futásból 0,8 · 1 = 80 jönne ki; 12 UTC: 1 · 1 = 100; a medián mindkét órában 60
    const calm = {
      'hiking/index': [60, 60, 60, 60],
      'hiking/score/temperature': [1, 0.8, 1, 1],
      'hiking/score/gust': [1, 1, 1, 1],
      'hiking/cutoff': [0, 0, 0, 0],
    };
    const told = (frame: IndexLayer, value = 60, changes: Parameters<typeof series>[1] = calm) =>
      at(frame, BUDAPEST, series(value, changes), ofMembers)!;
    expect(told(hour('09')).points).toEqual([20, 0, 0, 20]);
    expect(told(hour('12')).points).toEqual([0, 0, 0, 40]);
    expect(told(day).points).toEqual([10, 0, 0, 30]);
    expect(reasons(told(day)).map((r) => [r.item, r.when])).toEqual([
      [3, null], // a többi előrejelzésnek nincs napszaka
      [0, 'at'],
    ]);
    // a medián jobb is lehet, mint amit a futás mutat; kizárásnál a futás indexe 0 körüli
    expect(told(day, 95).points).toEqual([10, 0, 0, -5]);
    const closed = told(hour('12'), 60, { ...calm, 'hiking/cutoff': [0, 0, 1, 0] });
    expect(closed.points).toEqual([0, 0, 100, -60]);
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
