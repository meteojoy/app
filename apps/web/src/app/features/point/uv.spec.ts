import type { PointPack } from '@meteojoy/contracts';
import { solarElevation } from './sun';
import { uvLevel, uvMax } from './uv';

const BUDAPEST = { lat: 47.5, lon: 19.04 };
const HOURLY = Array.from({ length: 25 }, (_, h) => h);

/** A nap UV-indexe, ha a derült sugárzás `share` része ér le. */
function uv(
  day: string,
  point: { lat: number; lon: number; elevation?: number },
  share: (hour: number) => number = () => 1,
  hours = HOURLY,
): number | null {
  const steps = hours.map((h) => new Date(Date.parse(`${day}T00:00:00Z`) + h * 3_600_000));
  const radiation = steps.map((at, k) => {
    const sin = Math.sin((solarElevation(at, point.lat, point.lon) * Math.PI) / 180);
    return sin > 0 ? share(hours[k]!) * 1098 * sin * Math.exp(-0.057 / sin) : 0;
  });
  return uvMax(
    {
      pack: { steps: steps.map((s) => s.toISOString()) } as unknown as PointPack,
      values: new Map([['radiation', radiation]]),
    },
    day,
    point,
    'UTC',
  );
}

describe('uvMax', () => {
  // Referencia: TEMIS (KNMI), derült ég, a június–júliusi délidő sokévi átlaga
  it.each([
    ['Budapest', BUDAPEST, 7.5],
    ['Málaga', { lat: 36.7, lon: -4.4 }, 9.7],
    ['Oslo', { lat: 59.9, lon: 10.7 }, 5.1],
    ['Sodankylä', { lat: 67.4, lon: 26.6 }, 3.8],
  ])('matches the clear-sky climate in %s within 0.5', (_, point, expected) => {
    expect(Math.abs(uv('2026-07-01', point)! - expected)).toBeLessThanOrEqual(0.5);
  });

  it('is low in the winter of Budapest and moderate on Gran Canaria', () => {
    expect(uv('2026-12-31', BUDAPEST)!).toBeLessThan(1.2);
    expect(uvLevel(Math.round(uv('2026-12-31', { lat: 27.8, lon: -15.6 })!))).toBe('moderate');
  });

  it('drops under clouds, but less than the light does', () => {
    const clear = uv('2026-07-01', BUDAPEST)!;
    const overcast = uv('2026-07-01', BUDAPEST, () => 0.2)!;
    expect(overcast).toBeLessThan(0.75 * clear);
    expect(overcast).toBeGreaterThan(0.5 * clear);
    // a gap in the clouds around noon is enough for a high value
    expect(uv('2026-07-01', BUDAPEST, (h) => (h === 11 ? 1 : 0.2))!).toBeGreaterThan(0.95 * clear);
  });

  it('finds the noon maximum between steps six hours apart', () => {
    const coarse = uv('2026-07-01', BUDAPEST, () => 1, [0, 6, 12, 18, 24])!;
    expect(coarse).toBeCloseTo(uv('2026-07-01', BUDAPEST)!, 1);
  });

  it('grows with the elevation of a peak', () => {
    const plain = uv('2026-07-01', BUDAPEST)!;
    expect(uv('2026-07-01', { ...BUDAPEST, elevation: 2000 })! / plain).toBeCloseTo(1.106, 2);
  });

  it('gives zero in the polar night and nothing where the pack ends before sunset', () => {
    expect(uv('2026-12-21', { lat: 78.2, lon: 15.6 })).toBe(0);
    expect(uv('2026-07-01', BUDAPEST, () => 1, [0, 6, 12])).toBeNull();
  });

  it('gives nothing without radiation in the pack', () => {
    const pack = { steps: ['2026-07-01T00:00:00Z'] } as unknown as PointPack;
    expect(uvMax({ pack, values: new Map() }, '2026-07-01', BUDAPEST, 'UTC')).toBeNull();
  });
});

describe('uvLevel', () => {
  it('follows the bands of the WHO', () => {
    expect([2, 3, 5, 6, 7, 8, 10, 11].map(uvLevel)).toEqual([
      'low', 'moderate', 'moderate', 'high', 'high', 'very_high', 'very_high', 'extreme',
    ]); // prettier-ignore
  });
});
