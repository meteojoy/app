import { localDay, localDayBounds, wallClock } from './local-day';

const at = (iso: string) => Date.parse(iso);

describe('local days', () => {
  it('puts the hour after local midnight on the next day', () => {
    // Budapest télen UTC+1: 23:00 UTC már másnap 0:00
    expect(localDay(at('2026-12-09T22:59:00Z'), 'Europe/Budapest')).toBe('2026-12-09');
    expect(localDay(at('2026-12-09T23:00:00Z'), 'Europe/Budapest')).toBe('2026-12-10');
    expect(localDay(at('2026-12-09T23:00:00Z'), 'UTC')).toBe('2026-12-09');
    expect(wallClock(at('2026-12-09T23:00:00Z'), 'Europe/Budapest')).toBe(
      at('2026-12-10T00:00:00Z'),
    );
  });

  it('bounds a local day by its midnights, also across a daylight saving change', () => {
    const hours = ([start, end]: [number, number]) => (end - start) / 3_600_000;
    expect(localDayBounds('2026-12-10', 'Europe/Budapest')).toEqual([
      at('2026-12-09T23:00:00Z'),
      at('2026-12-10T23:00:00Z'),
    ]);
    expect(hours(localDayBounds('2026-03-29', 'Europe/Budapest'))).toBe(23);
    expect(hours(localDayBounds('2026-10-25', 'Europe/Budapest'))).toBe(25);
    expect(localDayBounds('2026-12-10', 'America/New_York')[0]).toBe(at('2026-12-10T05:00:00Z'));
  });
});
