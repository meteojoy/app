import type { Manifest, PointField, PointPack } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import type { IndexLayer } from '../map/frames';
import {
  bestStart,
  dayRevisions,
  inDarkness,
  modelDay,
  pointView,
  rawValue,
  sunshineHours,
  thunderChance,
  warningAt,
  warningLine,
} from './point-view';

const field = (f: Partial<PointField> & Pick<PointField, 'id' | 'kind'>): PointField => ({
  type: 'i16',
  scale: 1,
  offset: 0,
  nodata: -32768,
  unit: 'index',
  time: 'step',
  interpolation: 'bilinear',
  ...f,
});

const manifest = {
  activities: [
    {
      id: 'hiking',
      version: 1,
      name: { hu: 'Túrázás', en: 'Hiking' },
      daily: { hours: 'daylight', best_window_hours: 4 },
    },
    { id: 'cycling', version: 1, name: { hu: 'Kerékpár', en: 'Cycling' } },
  ],
  points: {
    fields: [
      field({ id: 'gust10m', kind: 'variable', variable: 'gust10m', unit: 'km/h' }),
      field({ id: 'hiking/index', kind: 'index', activity: 'hiking' }),
      field({
        id: 'hiking/score/gust',
        kind: 'score',
        activity: 'hiking',
        factor: 'gust',
        variable: 'gust10m',
      }),
      field({
        id: 'hiking/score/cloud',
        kind: 'score',
        activity: 'hiking',
        factor: 'cloud',
        variable: 'cloud',
      }),
      field({ id: 'hiking/cutoff', kind: 'cutoff', activity: 'hiking' }),
    ],
  },
} as unknown as Manifest;

const pack: PointPack = {
  access: 'free',
  path: 'free/runs/2026120900/points.pmtiles',
  steps: ['2026-12-09T06:00:00Z', '2026-12-09T09:00:00Z', '2026-12-09T12:00:00Z'],
  days: ['2026-12-09'],
};
const series: PointSeries = {
  pack,
  values: new Map<string, (number | null)[]>([
    ['gust10m', [20, 35, 50]],
    ['hiking/index', [60, 70, 40]],
    ['hiking/score/gust', [0.9, 0.6, 0.3]],
    ['hiking/score/cloud', [0.5, 0.8, 0.9]],
    ['hiking/cutoff', [0, 0, 1]],
    ['hiking/day_mean', [61.5]],
    ['hiking/best_window', [68]],
    ['hiking/best_window_start', [9]],
    ['cycling/day_mean', [null]],
    ['hiking/predictability', [96, 90, null]],
    ['hiking/day_predictability', [84]],
    ['hiking/day_low', [52]],
    ['hiking/day_high', [70]],
  ]),
};

const day = (date: string) => ({ time: { type: 'day', date } }) as IndexLayer;
const hour = (valid: string) => ({ time: { type: 'hour', valid } }) as IndexLayer;

describe('pointView', () => {
  it('shows the daily mean of every activity and explains the best window', () => {
    const view = pointView(manifest, series, day('2026-12-09'), 'hiking');
    expect(view.activities).toEqual([
      { id: 'hiking', value: 61.5 },
      { id: 'cycling', value: null },
    ]);
    expect(view.best).toEqual({
      start: new Date('2026-12-09T09:00:00Z'),
      end: new Date('2026-12-09T13:00:00Z'),
      value: 68,
    });
    expect(view.why?.at).toEqual(new Date('2026-12-09T09:00:00Z'));
    // a leggyengébb tényező elöl, a változó értékével és mértékegységével
    expect(view.why?.factors).toEqual([
      { factor: 'gust', score: 0.6, value: 35, unit: 'km/h' },
      { factor: 'cloud', score: 0.8, value: null, unit: '' },
    ]);
  });

  it('names no best window on a day when every hour is worth nothing', () => {
    const values = new Map(series.values).set('hiking/best_window', [0.2]);
    const view = pointView(manifest, { ...series, values }, day('2026-12-09'), 'hiking');
    expect(view.best).toBeNull();
    expect(view.why?.at).toEqual(new Date('2026-12-09T09:00:00Z'));
  });

  it('uses the hourly index and the cutoff flag of the frame hour', () => {
    const view = pointView(manifest, series, hour('2026-12-09T12:00:00Z'), 'hiking');
    expect(view.activities[0]).toEqual({ id: 'hiking', value: 40 });
    expect(view.best).toBeNull();
    expect(view.why?.cutoff).toBe(true);
    expect(view.day).toBe('2026-12-09');
    expect(view.hours.map((h) => h.value)).toEqual([60, 70, 40]);
  });

  it('gives the predictability of the frame and the ensemble band of every day', () => {
    expect(pointView(manifest, series, day('2026-12-09'), 'hiking').predictability).toBe(84);
    expect(pointView(manifest, series, hour('2026-12-09T09:00:00Z'), 'hiking').predictability).toBe(
      90,
    );
    // az ENS nem fedi le a lépést
    expect(
      pointView(manifest, series, hour('2026-12-09T12:00:00Z'), 'hiking').predictability,
    ).toBeNull();
    expect(pointView(manifest, series, day('2026-12-09'), 'hiking').outlook).toEqual([
      { day: '2026-12-09', value: 61.5, low: 52, high: 70, predictability: 84 },
    ]);
    // ENS nélkül a sáv üres, a napi érték megvan
    expect(pointView(manifest, series, day('2026-12-09'), 'cycling').outlook).toEqual([
      { day: '2026-12-09', value: null, low: null, high: null, predictability: null },
    ]);
  });

  it('marks frames beyond the free pack as premium', () => {
    const view = pointView(manifest, series, day('2026-12-16'), 'hiking');
    expect(view.premium).toBe(true);
    expect(view.why).toBeNull();
  });
});

describe('inDarkness', () => {
  const budapest = { lat: 47.5, lon: 19.04 }; // napkelte 7:2x, napnyugta 15:5x helyi idő (UTC+1)

  it('marks hourly frames after sunset and before sunrise for daylight activities', () => {
    expect(inDarkness(manifest, 'hiking', hour('2026-12-09T18:00:00Z'), budapest)).toBe(true);
    expect(inDarkness(manifest, 'hiking', hour('2026-12-09T05:00:00Z'), budapest)).toBe(true);
    expect(inDarkness(manifest, 'hiking', hour('2026-12-09T11:00:00Z'), budapest)).toBe(false);
  });

  it('never marks daily frames or activities without a daylight requirement', () => {
    expect(inDarkness(manifest, 'hiking', day('2026-12-09'), budapest)).toBe(false);
    expect(inDarkness(manifest, 'cycling', hour('2026-12-09T18:00:00Z'), budapest)).toBe(false);
  });
});

describe('bestStart', () => {
  const budapest = { lat: 47.5, lon: 19.04 }; // sunrise 06:16, sunset 14:54 UTC
  const start = (length: number, after = '2026-12-09T00:00:00Z', activity = 'hiking') =>
    bestStart(manifest, series, activity, '2026-12-09', length, budapest, Date.parse(after), 'UTC');

  it('finds the best start for the length, interpolating between the steps', () => {
    // hourly index from 07 UTC: 63.3, 66.7, 70, 60, 50, 40
    expect(start(2)).toEqual({
      start: new Date('2026-12-09T08:00:00Z'),
      end: new Date('2026-12-09T10:00:00Z'),
      value: expect.closeTo(68.33, 1),
    });
    expect(start(4)!.start).toEqual(new Date('2026-12-09T07:00:00Z'));
  });

  it('never starts in the past or runs out of daylight and data', () => {
    expect(start(2, '2026-12-09T09:30:00Z')!.start).toEqual(new Date('2026-12-09T10:00:00Z'));
    expect(start(2, '2026-12-09T11:30:00Z')).toBeNull();
    // 06 UTC is still dark: 7 hours would only fit from there
    expect(start(6)).not.toBeNull();
    expect(start(7)).toBeNull();
    expect(start(2, undefined, 'cycling')).toBeNull();
  });
});

describe('thunderChance', () => {
  const summer: PointSeries = {
    pack: {
      ...pack,
      steps: [
        '2026-07-01T09:00:00Z',
        '2026-07-01T12:00:00Z',
        '2026-07-01T15:00:00Z',
        '2026-07-01T23:00:00Z',
      ],
      days: ['2026-07-01'],
    },
    values: new Map([['thunder', [0, 20, 30, 40]]]),
  };
  const budapest = { lat: 47.5, lon: 19 };

  it('gives the value of the step in the hourly view', () => {
    const at = (valid: string) => thunderChance(summer, hour(valid), budapest);
    expect(at('2026-07-01T15:00:00Z')).toEqual({ value: 30, at: null });
    expect(at('2026-07-02T15:00:00Z')).toBeNull();
    expect(thunderChance(series, hour('2026-12-09T09:00:00Z'), budapest)).toBeNull();
  });

  it('combines the daylight hours of the day and names the likeliest time', () => {
    const chance = thunderChance(summer, day('2026-07-01'), budapest, 'UTC')!;
    // két háromórás időszak, utána három óra (16–18 UTC) még világos, 40%-kal
    expect(chance.value).toBeCloseTo(100 * (1 - 0.8 * 0.7 * 0.6), 0);
    expect(chance.at).toEqual(new Date('2026-07-01T16:00:00Z'));
  });
});

describe('warningAt', () => {
  const budapest = { lat: 47.5, lon: 19 };
  const winter = (warning: number[], counted?: number[]): PointSeries => ({
    pack: {
      ...pack,
      steps: ['03', '09', '12', '15', '18'].map((h) => `2026-12-09T${h}:00:00Z`),
      days: ['2026-12-09'],
    },
    values: new Map([
      ['cycling/warning', warning],
      ...(counted ? [['cycling/counted', counted] as const] : []),
    ]),
  });
  const daily = { hours: 'daylight', best_window_hours: 3 };
  const cycling = { ...manifest, activities: [{ id: 'cycling', daily }] } as unknown as Manifest;
  const at = (series: PointSeries, frame: IndexLayer) =>
    warningAt(cycling, series, frame, 'cycling', budapest, 'UTC');
  const text = (series: PointSeries) => {
    const warning = at(series, day('2026-12-09'));
    return warning && warningLine('Ice', warning, (d) => d.toISOString().slice(11, 16));
  };

  it('names the hours of the day that count and where it applies', () => {
    expect(text(winter([1, 1, 1, 0, 1]))).toBe('Ice (09:00–12:00)');
    expect(text(winter([1, 0, 1, 0, 1]))).toBe('Ice (12:00)');
    expect(text(winter([1, 0, 0, 0, 1]))).toBeNull(); // csak sötétben
    expect(text(winter([1, 1, 1, 0, 1], [0, 0, 1, 0, 0]))).toBe('Ice (12:00)');
  });

  it('gives only the text in the hourly view', () => {
    const night = at(winter([1, 0, 0, 0, 0]), hour('2026-12-09T03:00:00Z'))!;
    expect(warningLine('Ice', night, () => '')).toBe('Ice');
    expect(at(winter([1, 0, 0, 0, 0]), hour('2026-12-09T09:00:00Z'))).toBeNull();
    expect(at({ ...winter([]), values: new Map() }, day('2026-12-09'))).toBeNull();
  });
});

describe('dayRevisions', () => {
  const past = (activity: string, run: string) =>
    field({ id: `${activity}/day_mean/${run}`, kind: 'past_day_mean', activity, run });
  const runs = {
    ...manifest,
    run: { time: '2026-12-09T00:00:00Z' },
    points: { fields: [past('hiking', 'a'), past('cycling', 'a'), past('hiking', 'b')] },
  } as unknown as Manifest;
  const said = {
    pack: { ...pack, days: ['2026-12-09', '2026-12-10'] },
    values: new Map<string, (number | null)[]>([
      ['hiking/day_mean', [50, 60]],
      ['hiking/day_mean/a', [40, null]],
      ['cycling/day_mean/a', [10, 10]],
      ['hiking/day_mean/b', [45, 70]],
    ]),
  };

  it('lists what each run said about the day, the current one last', () => {
    expect(dayRevisions(runs, said, 'hiking', '2026-12-09')).toEqual([
      { run: 'a', value: 40 },
      { run: 'b', value: 45 },
      { run: '2026-12-09T00:00:00Z', value: 50 },
    ]);
  });

  it('leaves out the runs that did not reach the day, and gives nothing outside the pack', () => {
    expect(dayRevisions(runs, said, 'hiking', '2026-12-10').map((r) => r.value)).toEqual([70, 60]);
    expect(dayRevisions(runs, said, 'hiking', '2026-12-11')).toEqual([]);
  });
});

describe('modelDay', () => {
  const other = (id: string, about: Partial<PointField>) =>
    field({ id, kind: 'other_model', model: 'ifs', ...about });
  const merged = {
    layers: [
      { kind: 'index', activity: 'hiking', model: 'icon-eu', time: day('2026-12-09').time },
      { kind: 'index', activity: 'hiking', model: 'ifs', time: day('2026-12-10').time },
    ],
    points: {
      fields: [
        other('t2m/ifs', { variable: 't2m', unit: '°C' }),
        other('hiking/ifs', { activity: 'hiking', unit: 'index' }),
        other('cycling/ifs', { activity: 'cycling', unit: 'index' }),
      ],
    },
  } as unknown as Manifest;
  const series: PointSeries = {
    pack: {
      ...pack,
      steps: ['2026-12-09T00:00:00Z', '2026-12-10T00:00:00Z'],
      days: ['2026-12-09', '2026-12-10'],
    },
    values: new Map<string, (number | null)[]>([
      ['t2m', [6, 6]],
      ['t2m/ifs', [3, null]],
      ['hiking/day_mean', [70, 50]],
      ['hiking/ifs', [45, null]],
      ['cycling/ifs', [10, null]],
    ]),
  };

  it('puts the day of the other model beside the one on the map, the index first', () => {
    expect(modelDay(merged, series, 'hiking', '2026-12-09')).toEqual({
      shown: 'icon-eu',
      other: 'ifs',
      rows: [
        { id: 'index', unit: 'index', shown: 70, other: 45 },
        { id: 't2m', unit: '°C', shown: 6, other: 3 },
      ],
    });
  });

  it('gives nothing for a day of one model, or for a run without the fields', () => {
    expect(modelDay(merged, series, 'hiking', '2026-12-10')).toBeNull();
    const single = { ...merged, points: { fields: [] } } as unknown as Manifest;
    expect(modelDay(single, series, 'hiking', '2026-12-09')).toBeNull();
  });
});

describe('rawValue', () => {
  // the free pack of a run at 00 UTC: 3-hourly steps, the day ends at the last one
  const steps = Array.from({ length: 9 }, (_, k) =>
    new Date(Date.UTC(2026, 11, 9, 3 * k)).toISOString().replace('.000', ''),
  );
  const weather = (values: Record<string, (number | null)[]>): PointSeries => ({
    pack: { ...pack, steps },
    values: new Map(Object.entries(values)),
  });
  const noon = [0, 0, 0, 0, 1, 0, 0, 0, 0];

  it('gives the value of the step in the hourly view', () => {
    const at = weather({ t2m: noon.map((v) => 8 * v - 2), gust10m: [null, 30, ...noon.slice(2)] });
    expect(rawValue(at, hour('2026-12-09T12:00:00Z'), 't2m')).toBe(6);
    // the first step has no interval before it: the map shows the next one
    expect(rawValue(at, hour('2026-12-09T00:00:00Z'), 'gust10m')).toBe(30);
    expect(rawValue(at, hour('2026-12-11T00:00:00Z'), 't2m')).toBeNull();
    expect(rawValue(at, hour('2026-12-09T12:00:00Z'), 'cape')).toBeNull();
  });

  it('gives the highest value, the sum or the mean of the day like the daily layer', () => {
    const at = weather({
      t2m: noon.map((v) => 8 * v - 2),
      precip: [null, ...noon.slice(1).map((v) => 2 * v)],
      cloud: steps.map(() => 40),
    });
    expect(rawValue(at, day('2026-12-09'), 't2m')).toBe(6);
    expect(rawValue(at, day('2026-12-09'), 'precip')).toBe(6); // 3 hours, 2 mm each
    expect(rawValue(at, day('2026-12-09'), 'cloud')).toBeCloseTo(40);
    expect(rawValue(at, day('2026-12-11'), 't2m')).toBeNull();
  });
});

describe('sunshineHours', () => {
  const budapest = { lat: 47.5, lon: 19 };
  const hours = (cloud: (number | null)[], steps = ['00', '12', '23']) =>
    sunshineHours(
      {
        pack: { ...pack, steps: steps.map((h) => `2026-07-01T${h}:00:00Z`) },
        values: new Map([['cloud', cloud]]),
      },
      '2026-07-01',
      budapest,
      'UTC',
    );

  it('counts the hours with the sun above 3 degrees under a clear sky', () => {
    // the day is 15 h 55 min long; the sun needs about 25 minutes to climb to 3 degrees
    expect(hours([0, 0, 0])).toBeCloseTo(15.1, 0);
    expect(hours([100, 100, 100])).toBe(0);
  });

  it('leaves out the cloud share, interpolated between the steps', () => {
    const clear = hours([0, 0, 0])!;
    expect(hours([50, 50, 50])).toBeCloseTo(clear / 2, 5);
    // clouds build up all day: most of the sunshine is lost in the afternoon
    expect(hours([0, 0, 100])!).toBeGreaterThan(hours([100, 0, 0])!);
  });

  it('gives nothing when the pack does not cover the daylight or has no cloud', () => {
    expect(hours([0, 0], ['12', '23'])).toBeNull();
    expect(hours([0, null, 0])).toBeNull();
    expect(sunshineHours(series, '2026-12-09', budapest)).toBeNull();
  });
});
