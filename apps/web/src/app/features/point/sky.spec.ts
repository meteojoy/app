import type { PointSeries } from '../../core/data/points';
import type { IndexLayer } from '../map/frames';
import { type Conditions, describe as describeSky, skyAt } from './sky';

const CLEAR: Conditions = {
  cloud: 0,
  low: 0,
  mid: 0,
  high: 0,
  cape: 0,
  wet: false,
  snow: 0,
  ice: false,
  thunder: 0,
};
const sky = (c: Partial<Conditions>) => describeSky({ ...CLEAR, ...c });

describe('the kinds of cloud', () => {
  it.each([
    ['a clear sky', {}, []],
    ['patches high up', { cloud: 40, high: 40 }, ['cirrus']],
    ['a high veil', { cloud: 95, high: 95 }, ['cirrostratus']],
    ['patches at mid level', { cloud: 50, mid: 50 }, ['altocumulus']],
    ['a sheet at mid level', { cloud: 90, mid: 90 }, ['altostratus']],
    ['a low sheet, as in a cold pool', { cloud: 100, low: 100 }, ['stratus']],
    ['broken low clouds', { cloud: 50, low: 50 }, ['stratocumulus']],
    ['broken low clouds in unstable air', { cloud: 40, low: 40, cape: 300 }, ['cumulus']],
    ['steady rain', { cloud: 100, low: 90, mid: 100, wet: true }, ['nimbostratus']],
    ['a likely thunderstorm', { cloud: 80, low: 60, cape: 1500, thunder: 45 }, ['cumulonimbus']],
  ] as [string, Partial<Conditions>, string[]][])('%s', (_, conditions, clouds) => {
    expect(sky(conditions).clouds).toEqual(clouds);
  });

  it('names only what is seen from the ground, the largest first', () => {
    expect(sky({ cloud: 100, low: 100, mid: 100, high: 100 }).clouds).toEqual(['stratus']);
    expect(sky({ cloud: 80, low: 20, mid: 40, high: 70 }).clouds).toEqual([
      'cirrus',
      'altocumulus',
      'stratocumulus',
    ]);
  });

  it('stays silent about the kinds when the run has no cloud levels', () => {
    const { clouds, oktas } = sky({ cloud: 60, low: null, mid: null, high: null });
    expect(clouds).toEqual([]);
    expect(oktas).toBe(5);
  });
});

describe('the precipitation', () => {
  it.each([
    [{ cloud: 100, wet: true, snow: 0 }, 'rain'],
    [{ cloud: 50, wet: true, snow: 0 }, 'shower'],
    [{ cloud: 100, wet: true, snow: 0.5 }, 'sleet'],
    [{ cloud: 100, wet: true, snow: 1 }, 'snow'],
    [{ cloud: 50, wet: true, snow: 1 }, 'snowShower'],
    [{ cloud: 100, wet: true, snow: 1, ice: true }, 'ice'],
    [{ cloud: 100 }, null],
  ] as [Partial<Conditions>, string | null][])('%o is %s', (conditions, expected) => {
    expect(sky(conditions).precipitation).toBe(expected);
  });

  it('never falls from a clear sky', () => {
    expect(sky({ cloud: 3, wet: true })).toMatchObject({ oktas: 1, precipitation: 'shower' });
  });
});

describe('skyAt', () => {
  const POINT = { lat: 47.5, lon: 19 };
  // december 9.: a nap kb. 06:15 és 14:55 UTC között van fent
  const steps = ['00', '03', '06', '09', '12', '15', '18', '21'].map(
    (h) => `2026-12-09T${h}:00:00Z`,
  );
  const series = {
    pack: { access: 'free', path: '', steps, days: ['2026-12-09'] },
    values: new Map<string, (number | null)[]>([
      ['t2m', [-8, -9, -9, -3, 4, 6, 1, 0]],
      ['td2m', [-9, -10, -10, -5, -2, -2, -1, -1]],
      ['cloud', [100, 100, 100, 20, 40, 100, 100, 100]],
      ['precip', [null, 0, 0, 0, 0, 0, 2, 2]],
    ]),
  } as unknown as PointSeries;
  const frame = (time: object) => ({ time }) as unknown as IndexLayer;
  const day = frame({ type: 'day', date: '2026-12-09' });
  const hour = (h: string) => frame({ type: 'hour', valid: `2026-12-09T${h}:00:00Z` });

  it('takes a day from its light hours', () => {
    const sky = skyAt(series, day, POINT, null, 'UTC')!;
    expect(sky).toMatchObject({ oktas: 2, precipitation: null, temperature: 4, daily: true });
  });

  it('takes an hour as it is, and knows the night', () => {
    expect(skyAt(series, hour('12'), POINT, null)).toMatchObject({ oktas: 3, night: false });
    const evening = skyAt(series, hour('18'), POINT, null);
    expect(evening).toMatchObject({ night: true, temperature: 1, daily: false });
    expect(evening!.precipitation).toBe('snow');
  });

  it('uses the temperature and the precipitation of the summit', () => {
    const summit = { at: new Date(steps[4]!), t: -6, precip: 1, snow: 100 };
    const sky = skyAt(series, day, POINT, summit, 'UTC');
    expect(sky).toMatchObject({ temperature: -6, precipitation: 'snowShower', daily: false });
  });

  it('counts every hour of a sparse step in the thunder of the day', () => {
    // nyolc világos óra, háromóránként 25%: együtt 54%, nem 25%
    const values = new Map(series.values).set(
      'thunder',
      steps.map(() => 25),
    );
    expect(skyAt({ ...series, values }, day, POINT, null, 'UTC')!.thunder).toBe(true);
    expect(skyAt({ ...series, values }, hour('12'), POINT, null)!.thunder).toBe(false);
  });

  it('is empty outside the pack', () => {
    expect(
      skyAt(series, frame({ type: 'day', date: '2026-12-20' }), POINT, null, 'UTC'),
    ).toBeNull();
  });
});
