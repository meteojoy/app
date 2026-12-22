import { solarElevation } from '../point/sun';
import { sunArc } from './sun-path';

describe('sunArc', () => {
  it('rises from the horizon, peaks at the true noon elevation and sets on the horizon', () => {
    // Budapest, téli napforduló: delelési magasság kb. 90 − 47,5 − 23,4 ≈ 19°
    const arc = sunArc('2026-12-21', 47.5, 19.04, 'UTC');
    expect(arc.peak?.elevation).toBeCloseTo(19.1, 0);
    // a delelés 10:4x UTC körül (helyi dél 11:44 UTC+1 szerint), az x tengely 0–24 óra
    expect(arc.peak!.x / 144).toBeGreaterThan(10.5 / 24);
    expect(arc.peak!.x / 144).toBeLessThan(11 / 24);
    const [first, ...rest] = arc.path.split(/(?=[ML])/);
    expect(first).toMatch(/^M[\d.]+ 30$/); // napkelte: a horizonton
    expect(rest.at(-1)).toMatch(/^L[\d.]+ 30$/); // napnyugta: a horizonton
    // ahol az ív a horizontról indul, ott a nap magassága 0 (a geometriai napkelte, kb. 6:34 UTC)
    const minutes = (Number(first!.slice(1).split(' ')[0]) / 144) * 24 * 60;
    const sunrise = new Date(Date.parse('2026-12-21T00:00:00Z') + minutes * 60_000);
    expect(Math.abs(solarElevation(sunrise, 47.5, 19.04))).toBeLessThan(0.1);
  });

  it('draws nothing in the polar night and keeps the scale for the sun below the horizon', () => {
    const arc = sunArc('2026-12-21', 71, 25);
    expect(arc.path).toBe('');
    expect(arc.peak).toBeNull();
    expect(arc.y(-10)).toBe(30);
  });
});
