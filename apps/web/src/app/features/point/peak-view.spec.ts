import type { Manifest, PeakField, PointPack } from '@meteojoy/contracts';
import type { PeakSeries } from '../../core/data/peaks';
import type { IndexLayer } from '../map/frames';
import type { PointSeries } from '../../core/data/points';
import { compass, peakView, ratedView } from './peak-view';

// a pipeline sorrendje: szintenként t, wind, wind_dir, feels_like, snow, cloud, utána a csúcs lökése
// és túraindexe, a fagyhatár, a csapadék és a felhőalap
const variables = ['t', 'wind', 'wind_dir', 'feels_like', 'snow', 'cloud'];
const units: Record<string, string> = {
  t: '°C',
  wind: 'km/h',
  wind_dir: '°',
  feels_like: '°C',
  snow: '%',
  cloud: 'bool',
};
const fields: PeakField[] = [
  ...(['summit', 'mid', 'valley'] as const).flatMap((level) =>
    variables.map((variable) => ({
      id: `${level}/${variable}`,
      kind: 'variable' as const,
      variable,
      level,
      unit: units[variable]!,
      time: 'step' as const,
    })),
  ),
  {
    id: 'summit/gust',
    kind: 'variable',
    variable: 'gust',
    level: 'summit',
    unit: 'km/h',
    time: 'step',
  },
  {
    id: 'summit/hiking/index',
    kind: 'index',
    activity: 'hiking',
    level: 'summit',
    unit: 'index',
    time: 'step',
  },
  { id: 'freezing_level', kind: 'variable', variable: 'freezing_level', unit: 'm', time: 'step' },
  { id: 'precip', kind: 'variable', variable: 'precip', unit: 'mm/h', time: 'step' },
  { id: 'cloud_base', kind: 'variable', variable: 'cloud_base', unit: 'm', time: 'step' },
];
const PRECIP = fields.findIndex((f) => f.id === 'precip');
const manifest = { peaks: { zoom: 12, fields, packs: [] } } as unknown as Manifest;

const pack: PointPack = {
  access: 'free',
  path: 'free/runs/2026120900/peaks.pmtiles',
  // budapesti idő szerint: 12-08 22:00, 12-09 10:00, 13:00, 22:00, 12-10 00:00
  steps: [
    '2026-12-08T21:00:00Z',
    '2026-12-09T09:00:00Z',
    '2026-12-09T12:00:00Z',
    '2026-12-09T21:00:00Z',
    '2026-12-09T23:00:00Z',
  ],
  days: [],
};
// a mező i, a lépés k értéke 10 · i + k; a csapadék a 0. lépésnél null
const series: PeakSeries = {
  pack,
  peak: {
    osm_id: 26863355,
    lat: 47.8726,
    lon: 20.00798,
    elevation: 1014,
    levels: { summit: 1014, mid: 641, valley: 267 },
    values: fields.map((_, i) =>
      pack.steps.map((_, k) => (i === PRECIP && k === 0 ? null : 10 * i + k)),
    ),
  },
};

const day = (date: string, activity = 'hiking') =>
  ({ activity, time: { type: 'day', date } }) as IndexLayer;
const hour = (valid: string) =>
  ({ activity: 'hiking', time: { type: 'hour', valid } }) as IndexLayer;
const zone = 'Europe/Budapest';

describe('peakView', () => {
  it('takes the steps of the local day and marks local noon in the day view', () => {
    const view = peakView(manifest, series, day('2026-12-09'), zone)!;
    expect(view.times.map((t) => t.toISOString())).toEqual([
      '2026-12-09T09:00:00.000Z',
      '2026-12-09T12:00:00.000Z',
      '2026-12-09T21:00:00.000Z',
    ]);
    expect(view.current).toBe(1); // 13:00 a legközelebbi a helyi délhez
    expect(view.levels.map((l) => [l.level, l.elevation])).toEqual([
      ['summit', 1014],
      ['mid', 641],
      ['valley', 267],
    ]);
    expect(view.levels[0]).toMatchObject({
      t: [1, 2, 3],
      wind: [11, 12, 13],
      windDir: [21, 22, 23],
      feelsLike: [31, 32, 33],
      snow: [41, 42, 43],
      cloud: [51, 52, 53],
      gust: [181, 182, 183],
      index: [191, 192, 193],
    });
    expect(view.levels[2]!.t).toEqual([121, 122, 123]);
    expect(view.levels[1]!.gust).toEqual([null, null, null]); // lökés csak a csúcson
    expect(view.levels[1]!.index).toEqual([null, null, null]);
    expect(view.freezingLevel).toEqual([201, 202, 203]);
    expect(view.cloudBase).toEqual([221, 222, 223]);
    expect(view.units).toMatchObject({
      t: '°C',
      wind: 'km/h',
      freezing_level: 'm',
      precip: 'mm/h',
    });
  });

  it('has the summit index only for the activity of the frame', () => {
    const view = peakView(manifest, series, day('2026-12-09', 'cycling'), zone)!;
    expect(view.levels[0]!.index).toEqual([null, null, null]);
  });

  it('keeps one level where the three coincide', () => {
    const low = {
      ...series,
      peak: { ...series.peak, levels: { summit: 150, mid: 150, valley: 150 } },
    };
    expect(peakView(manifest, low, day('2026-12-09'), zone)!.levels.map((l) => l.level)).toEqual([
      'summit',
    ]);
  });

  it('marks the step of the frame hour', () => {
    expect(peakView(manifest, series, hour('2026-12-09T21:00:00Z'), zone)!.current).toBe(2);
  });

  it('keeps the missing precipitation of the first step', () => {
    expect(peakView(manifest, series, day('2026-12-08'), zone)!.precip).toEqual([null]);
  });

  it('has nothing for a day outside the pack', () => {
    expect(peakView(manifest, series, day('2026-12-14'), zone)).toBeNull();
  });
});

describe('compass', () => {
  it('names the eight directions the wind comes from', () => {
    expect([0, 22.4, 22.6, 90, 180, 279, 337.4, 359.9].map(compass)).toEqual([
      'N',
      'N',
      'NE',
      'E',
      'S',
      'W',
      'NW',
      'N',
    ]);
  });
});

describe('ratedView', () => {
  const surface: PointSeries = {
    pack: { ...pack, days: ['2026-12-09'] },
    values: new Map([
      ['hiking/day_mean', [60]],
      ['cycling/day_mean', [70]],
    ]),
  };
  const all = { ...manifest, activities: [{ id: 'hiking' }, { id: 'cycling' }] } as Manifest;
  const rate = (peak: PeakSeries | null, activity: string) =>
    ratedView(all, surface, peak, day('2026-12-09', activity), activity, series.peak, zone);
  const activities = [
    { id: 'hiking', value: 192, summit: true }, // a csúcs déli indexe
    { id: 'cycling', value: 70 }, // ennek a csúcson nincs sajátja
  ];

  it('gives the index of the summit to every activity that has one, whichever is chosen', () => {
    const hiking = rate(series, 'hiking');
    expect(hiking.activities).toEqual(activities);
    expect(hiking.summitAt).toEqual(new Date('2026-12-09T12:00:00Z'));
    expect(hiking.source.values.get('hiking/index')).toEqual([191, 192, 193]);

    const cycling = rate(series, 'cycling');
    expect(cycling.activities).toEqual(activities);
    expect(cycling.summitAt).toBeNull();
    expect(cycling.source).toBe(surface);
  });

  it('keeps the surface where there is no peak', () => {
    const view = rate(null, 'hiking');
    expect(view.activities.map((a) => a.value)).toEqual([60, 70]);
    expect(view.source).toBe(surface);
  });
});
