import { sunTimes } from './sun';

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
    expect(night).toEqual({ sunrise: null, sunset: null, daylightMinutes: 0 });
    const day = sunTimes('2026-06-21', 78.22, 15.65);
    expect([day.sunrise, day.sunset, day.daylightMinutes]).toEqual([null, null, 1440]);
  });
});
