import { solarElevation, sunTimes } from './sun';

const BUDAPEST = [47.4979, 19.0402] as const;
const minutes = (date: Date | null) =>
  date ? date.getUTCHours() * 60 + date.getUTCMinutes() : NaN;

describe('sunTimes', () => {
  // Referencia (Budapest): nyári napforduló 4:46 / 20:45 CEST, téli 7:29 / 15:54 CET
  it('matches the published sunrise and sunset in Budapest within 3 minutes', () => {
    const summer = sunTimes('2026-06-21', ...BUDAPEST);
    expect(Math.abs(minutes(summer.sunrise) - (2 * 60 + 46))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutes(summer.sunset) - (18 * 60 + 45))).toBeLessThanOrEqual(3);
    const winter = sunTimes('2026-12-21', ...BUDAPEST);
    expect(Math.abs(minutes(winter.sunrise) - (6 * 60 + 29))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutes(winter.sunset) - (14 * 60 + 54))).toBeLessThanOrEqual(3);
    expect(Math.abs(winter.daylightMinutes - (8 * 60 + 25))).toBeLessThanOrEqual(5);
  });

  it('reports no sunrise or sunset in polar day and night', () => {
    const night = sunTimes('2026-12-21', 78.22, 15.65); // Longyearbyen
    expect(night).toEqual({ sunrise: null, sunset: null, daylightMinutes: 0, golden: [] });
    const day = sunTimes('2026-06-21', 78.22, 15.65);
    expect([day.sunrise, day.sunset, day.daylightMinutes]).toEqual([null, null, 1440]);
  });

  it('finds the morning and evening golden hour between −4° and +6° around sunrise and sunset', () => {
    const winter = sunTimes('2026-12-21', ...BUDAPEST);
    const [morning, evening] = winter.golden;
    expect(winter.golden).toHaveLength(2);
    expect(morning!.start < winter.sunrise! && winter.sunrise! < morning!.end).toBe(true);
    expect(evening!.start < winter.sunset! && winter.sunset! < evening!.end).toBe(true);
    const elevation = (time: Date) => solarElevation(time, ...BUDAPEST);
    expect(elevation(morning!.start)).toBeCloseTo(-4, 1);
    expect(elevation(morning!.end)).toBeCloseTo(6, 1);
    expect(elevation(evening!.start)).toBeCloseTo(6, 1);
    expect(elevation(evening!.end)).toBeCloseTo(-4, 1);
  });

  it('keeps one golden hour all day when the sun stays below 6°', () => {
    // Rovaniemi, téli napforduló: a nap épp csak felkel (delelés kb. 0°)
    const low = sunTimes('2026-12-21', 66.5, 25.73);
    expect(low.sunrise).not.toBeNull();
    expect(low.golden).toHaveLength(1);
    expect(low.golden[0]!.start < low.sunrise! && low.sunset! < low.golden[0]!.end).toBe(true);
  });
});
