import type { Manifest } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import { dayMatrix } from './day-matrix';

const frame = (activity: string, date: string) => ({
  id: `${activity}/day/${date}`,
  kind: 'index',
  activity,
  time: { type: 'day', date },
});
const FREE = ['2026-12-08', '2026-12-09', '2026-12-10'];
const PREMIUM = ['2026-12-11'];
const manifest = {
  activities: [{ id: 'hiking' }, { id: 'beach' }],
  layers: ['hiking', 'beach'].flatMap((a) => [...FREE, ...PREMIUM].map((d) => frame(a, d))),
} as unknown as Manifest;
const forecast = (days: string[], hiking: (number | null)[], beach: number[]) => ({
  series: {
    pack: { access: 'free', path: '', steps: [], days },
    values: new Map([
      ['hiking/day_mean', hiking],
      ['beach/day_mean', beach],
    ]),
  } satisfies PointSeries,
  peak: null,
});
const point = { lat: 47.5, lon: 19 };

describe('dayMatrix', () => {
  it('joins the packs from today on and finds the best day of every activity', () => {
    const packs = [forecast(FREE, [99, 61.4, null], [0, 0.2, 0]), forecast(PREMIUM, [72.6], [0.4])];
    expect(dayMatrix(manifest, packs, point, '2026-12-09')).toEqual({
      days: ['2026-12-09', '2026-12-10', '2026-12-11'],
      rows: [
        { id: 'hiking', index: [61, null, 73], best: 73, summit: false },
        // ahol minden nap nullát ér, nincs legjobb
        { id: 'beach', index: [0, 0, 0], best: null, summit: false },
      ],
    });
  });

  it('is empty where there is no forecast', () => {
    expect(dayMatrix(manifest, [{ series: null, peak: null }], point, '2026-12-09').days).toEqual(
      [],
    );
  });
});
