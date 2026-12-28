import type { MountainIndex } from '@meteojoy/contracts';
import { describe, expect, it } from 'vitest';
import { rangesAround, rankOn } from './nearby';

const BUDAPEST = { lat: 47.5, lon: 19.04 };

const range = (lat: number, lon: number, index: (number | null)[]) => ({
  name: { hu: 'x', en: 'x' },
  lat,
  lon,
  index,
  best: index.map(() => [lat, lon] as [number, number]),
});

const INDEX: MountainIndex = {
  schema_version: 1,
  run_id: '2026122100',
  activity: 'hiking',
  days: ['2026-12-21', '2026-12-22', '2026-12-23'],
  mountains: {
    matra: range(47.88, 19.95, [10, 70, 40]),
    borzsony: range(47.92, 18.93, [20, 70, null]),
    mecsek: range(46.17, 18.21, [90, 95, 50]),
  },
};

describe('rangesAround', () => {
  it('keeps the ranges within the radius, with their distance', () => {
    const found = rangesAround(INDEX, BUDAPEST, 100);
    expect(found.map((r) => r.id)).toEqual(['matra', 'borzsony']);
    expect(Math.round(found[0]!.km)).toBe(80); // haversine: 80,2 km
    expect(rangesAround(INDEX, BUDAPEST, 200)).toHaveLength(3);
  });

  it('drops the past days from every series', () => {
    const [matra] = rangesAround(INDEX, BUDAPEST, 100, 1);
    expect(matra!.index).toEqual([70, 40]);
    expect(matra!.best).toHaveLength(2);
  });
});

describe('rankOn', () => {
  const ids = (day: number) => rankOn(rangesAround(INDEX, BUDAPEST, 200), day).map((r) => r.id);

  it('puts the best index of the day first, the nearer one on a tie', () => {
    expect(ids(0)).toEqual(['mecsek', 'borzsony', 'matra']);
    expect(ids(1)).toEqual(['mecsek', 'borzsony', 'matra']);
  });

  it('puts a range without a value last', () => {
    expect(ids(2)).toEqual(['mecsek', 'matra', 'borzsony']);
  });
});
