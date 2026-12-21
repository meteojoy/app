import { solarElevation } from '../point/sun';
import { nightPolygon } from './night';

describe('nightPolygon', () => {
  // napforduló, napéjegyenlőség körül és egy átlagos nap, különböző órákban
  const times = [
    '2026-12-21T12:00:00Z',
    '2026-06-21T03:00:00Z',
    '2026-03-20T18:00:00Z',
    '2026-10-05T07:30:00Z',
  ];

  it.each(times)('follows the line where the sun is on the horizon (%s)', (iso) => {
    const time = new Date(iso);
    const ring = nightPolygon(time).geometry.coordinates[0]!;
    const pole = ring.at(-2)![1]!; // a sötét pólus
    for (const [lon, lat] of ring.slice(0, -3)) {
      // a terminátoron a magasság 0, a sötét pólus felé negatív, a másik oldalon pozitív
      expect(Math.abs(solarElevation(time, lat!, lon!))).toBeLessThan(0.01);
      const toward = Math.sign(pole);
      if (Math.abs(lat! + toward) < 89)
        expect(solarElevation(time, lat! + toward, lon!)).toBeLessThan(0);
      if (Math.abs(lat! - toward) < 89)
        expect(solarElevation(time, lat! - toward, lon!)).toBeGreaterThan(0);
    }
  });

  it('closes the ring over the dark pole', () => {
    const ring = nightPolygon(new Date('2026-12-21T12:00:00Z')).geometry.coordinates[0]!;
    expect(ring.at(-1)).toEqual(ring[0]);
    expect(ring.at(-2)).toEqual([-180, 90]); // decemberben az északi sark sötét
  });
});
