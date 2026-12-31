import type { Manifest, PeakField, PointField, PointPack } from '@meteojoy/contracts';
import type { PeakSeries } from '../../core/data/peaks';
import type { PointSeries } from '../../core/data/points';
import type { IndexLayer } from '../map/frames';
import { type CardSource, shareCard } from './share-card';

const manifest = {
  run: { published_at: '2026-06-09T06:30:00Z' },
  attribution: [
    { name: 'ECMWF open data', license: 'CC-BY-4.0', url: 'https://www.ecmwf.int' },
    { name: 'OpenStreetMap contributors', license: 'ODbL-1.0', url: 'https://www.osm.org' },
  ],
  activities: [
    {
      id: 'hiking',
      name: { hu: 'Túrázás', en: 'Hiking' },
      daily: { hours: 'daylight', best_window_hours: 4 },
    },
  ],
  points: {
    fields: [
      { id: 'utci', kind: 'variable', variable: 'utci', unit: '°C' },
      { id: 'gust10m', kind: 'variable', variable: 'gust10m', unit: 'km/h' },
      {
        id: 'hiking/score/temperature',
        kind: 'score',
        activity: 'hiking',
        factor: 'temperature',
        variable: 'utci',
      },
      {
        id: 'hiking/score/gust',
        kind: 'score',
        activity: 'hiking',
        factor: 'gust',
        variable: 'gust10m',
      },
    ] as PointField[],
  },
  peaks: {
    fields: [
      { id: 'summit/t', kind: 'variable', variable: 't', level: 'summit', unit: '°C' },
      { id: 'summit/gust', kind: 'variable', variable: 'gust', level: 'summit', unit: 'km/h' },
      { id: 'summit/hiking/index', kind: 'index', activity: 'hiking', level: 'summit' },
    ] as PeakField[],
  },
} as unknown as Manifest;

const pack: PointPack = {
  access: 'free',
  path: 'points.pmtiles',
  steps: ['2026-06-09T00:00:00Z', '2026-06-09T09:00:00Z', '2026-06-09T12:00:00Z'],
  days: ['2026-06-09'],
};
const series: PointSeries = {
  pack,
  values: new Map<string, (number | null)[]>([
    ['utci', [8, 21, 24]],
    ['gust10m', [10, 20, 30]],
    ['thunder', [0, 0, 40]],
    ['hiking/index', [50, 82, 64]],
    ['hiking/score/temperature', [0.9, 0.9, 0.9]],
    ['hiking/score/gust', [0.9, 0.6, 0.5]],
    ['hiking/day_mean', [73.4]],
    ['hiking/best_window', [82]],
    ['hiking/best_window_start', [9]],
  ]),
};
const peak = {
  pack,
  peak: {
    levels: { summit: 2663, mid: 2000, valley: 1500 },
    values: [
      [-4, -1, 0],
      [60, 70, 80],
      [10, 30, 24],
    ],
  },
} as unknown as PeakSeries;

const day = (date: string) => ({ activity: 'hiking', time: { type: 'day', date } }) as IndexLayer;
const hour = (valid: string) =>
  ({ activity: 'hiking', time: { type: 'hour', valid } }) as IndexLayer;
/** A kulcs és a paraméterek, hogy a teszt ne függjön a szövegtől. */
const t = (key: string, params?: Record<string, unknown>) =>
  [key, ...Object.values(params ?? {})].join('|');
const card = (source: Partial<CardSource> = {}) =>
  shareCard(
    {
      manifest,
      point: { lat: 47.5, lon: 19, name: 'Gerlach' },
      series,
      peak: null,
      frame: day('2026-06-09'),
      activity: { id: 'hiking', name: 'Hiking' },
      ...source,
    },
    'en',
    t,
    'UTC',
  );

describe('shareCard', () => {
  it('always carries the required notices, the sources and the age of the forecast', () => {
    for (const frame of [day('2026-06-09'), hour('2026-06-09T09:00:00Z')]) {
      const [legal, sources, issued] = card({ frame })!.notes;
      expect(legal).toBe('uncertified. legend.notWarning');
      expect(sources).toBe('sources|ECMWF, CC BY 4.0');
      expect(issued).toContain('Jun 9, 2026');
    }
  });

  it('carries the warning of the activity with its hours', () => {
    expect(card()!.warning).toBeNull();
    const values = new Map([...series.values, ['hiking/warning', [0, 1, 1]] as const]);
    const [hiking] = manifest.activities;
    const activities = [{ ...hiking!, warning: { hu: 'Jég', en: 'Ice' } }];
    const shown = card({ manifest: { ...manifest, activities }, series: { ...series, values } })!;
    expect(shown.warning).toBe('Ice (09:00–12:00)');
  });

  it('shows the same day as the bubble, with the chance of thunder', () => {
    const shown = card()!;
    expect(shown.when).toBe('Tuesday, June 9');
    expect(shown.indexText).toBe('73');
    expect(shown.verdict).toBe('point.verdict.3');
    expect(shown.best).toBe('point.bestWindow|09:00|82|13:00');
    expect(shown.thunder).toMatch(/^point\.thunder\.day\|40\|/);
    expect(shown.weather).toEqual({
      title: 'share.weather|09:00',
      facts: [
        { label: 'point.factors.temperature', value: '21 °C' },
        { label: 'point.factors.gust', value: '20 km/h' },
      ],
    });
  });

  it('leaves the dark hours out of the hourly bars', () => {
    // 0, 9 és 12 órás lépések: az oszlopok a felezőpontokban érnek össze
    expect(card()!.hours.bars).toEqual([
      { from: 4.5, to: 10.5, value: 82 },
      { from: 10.5, to: 13.5, value: 64 },
    ]);
  });

  it('shows the weather of the summit on a peak, not that of the model surface', () => {
    const { title, facts } = card({ peak })!.weather;
    expect(title).toBe('point.peak.summit|12:00');
    expect(facts[0]).toEqual({ label: 'meteogram.temperature', value: '0 °C' });
    expect(facts[2]).toEqual({ label: 'point.factors.gust', value: '80 km/h' });
  });

  it('rates the summit itself on a peak: index, hours and best window', () => {
    const shown = card({ peak })!;
    expect(shown.activity).toBe('Hiking · point.peak.summit|12:00');
    expect(shown.indexText).toBe('24');
    expect(shown.verdict).toBe('point.verdict.1');
    expect(shown.alt).toContain('Hiking · point.peak.summit|12:00: 24 (point.verdict.1)');
    expect(shown.hours.bars.map((b) => b.value)).toEqual([30, 24]);
    // a felszín 82-es sávja és a rá vonatkozó megbízhatóság nem kerülhet a csúcs száma mellé
    // 8–12 óra: (27,8 + 30 + 28 + 26) / 4
    expect(shown.best).toBe('point.bestWindow|08:00|28|12:00');
    expect(shown.certainty).toBeNull();
  });

  it('keeps the index of the surface where the peak has none for the activity', () => {
    const { peaks } = manifest;
    const fields = peaks!.fields.filter(({ kind }) => kind !== 'index');
    const shown = card({ peak, manifest: { ...manifest, peaks: { ...peaks!, fields } } })!;
    expect(shown.indexText).toBe('73');
    expect(shown.activity).toBe('Hiking');
  });

  it('gives no index in the dark', () => {
    const night = card({ frame: hour('2026-06-09T00:00:00Z') })!;
    expect(night.index).toBeNull();
    expect(night.verdict).toBe('point.night');
  });

  it('gives no card for a day outside the free pack', () => {
    expect(card({ frame: day('2026-06-20') })).toBeNull();
  });
});
