import { yearView } from './year-view';

const HOUR = 3_600_000;
const RAX = [47.72, 15.78] as const;
const ZONE = 'Europe/Budapest';

/** `days` nap háromórás lépései az első nap 03:00-tól (UTC), ahogy a pipeline írja. */
const steps = (from: string, days: number) =>
  Array.from({ length: days * 8 }, (_, k) =>
    new Date(Date.parse(from) + (k + 1) * 3 * HOUR).toISOString(),
  );

describe('yearView', () => {
  it('draws one column per day between sunrise and sunset, in local time', () => {
    const times = steps('2026-06-21', 2);
    const { days, cells, daylight, excellent } = yearView(
      times,
      times.map(() => 90),
      ...RAX,
      ZONE,
    );
    expect(days.map((d) => new Date(d.date).toISOString().slice(0, 10))).toEqual([
      '2026-06-21',
      '2026-06-22',
    ]);
    // a Raxon a nyári napforduló: napkelte 4:58, napnyugta 20:59 (CEST)
    const [sunrise, sunset] = days[0]!.light!;
    expect(sunrise).toBeCloseTo(4 + 58 / 60, 1);
    expect(sunset).toBeCloseTo(20 + 59 / 60, 1);
    // az első napon 5 óra (03 UTC) előtt nincs lépés
    expect(cells[0]!.from).toBe(5);
    expect(cells.find((c) => c.day === 1)!.from).toBe(days[1]!.light![0]);
    expect(cells.at(-1)!.to).toBe(days[1]!.light![1]);
    expect(sunset - sunrise).toBeCloseTo(16, 1);
    expect([daylight, excellent]).toEqual([32, 32]);
  });

  it('jumps by an hour when the clocks change', () => {
    const times = steps('2026-03-28', 2);
    const { days } = yearView(
      times,
      times.map(() => 0),
      ...RAX,
      ZONE,
    );
    expect(days[1]!.light![0] - days[0]!.light![0]).toBeCloseTo(1, 1);
  });

  it('interpolates between the steps and leaves a gap next to a missing one', () => {
    const times = steps('2026-06-21', 1);
    const index = [0, 0, 30, 60, null, 100, 100, 100]; // 3, 6, 9, 12, 15, 18, 21, 24 UTC
    const { cells } = yearView(times, index, ...RAX, 'UTC');
    const at = (hour: number) => cells.find((c) => Math.floor(c.from) === hour)?.value;
    expect(at(7)).toBeCloseTo(15); // 7:30, félúton 6 és 9 között
    expect(at(13)).toBeUndefined();
    expect(at(16)).toBeUndefined();
    expect(at(18)).toBe(100);
  });

  it('gives the mean of the daylight hours as the index of the day', () => {
    const times = steps('2026-03-20', 1);
    const index = [0, 0, 40, 80, 80, 40, 0, 0]; // 3, 6, 9, 12, 15, 18, 21, 24 UTC
    const { days, cells } = yearView(times, index, ...RAX, 'UTC');
    // napkelte 5:00, napnyugta 17:08: a 17. óra közepe már sötét, nem számít bele
    const light = cells.filter((c) => c.from < 17).map((c) => c.value);
    expect(light).toHaveLength(12);
    expect(days[0]!.value).toBeCloseTo(light.reduce((sum, v) => sum + v, 0) / 12);
    const missing = yearView(
      times,
      index.map(() => null),
      ...RAX,
      'UTC',
    );
    expect(missing.days[0]!.value).toBeNull();
  });

  it('leaves out the polar night', () => {
    const times = steps('2026-12-21', 1);
    const { days, cells } = yearView(
      times,
      times.map(() => 50),
      69.65,
      18.96,
      'Europe/Oslo',
    );
    expect(days[0]!.light).toBeNull();
    expect(cells).toEqual([]);
  });
});
