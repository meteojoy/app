import type { AirportIndex, Route, RouteNetwork } from '@meteojoy/contracts';
import { describe, expect, it } from 'vitest';
import {
  type TripQuery,
  isoWeekday,
  joinDays,
  rankTrips,
  stayPredictability,
  stayScore,
} from './rank';

// 2026-12-21 hétfő
const DAYS = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'];

function network(routes: Record<string, Route[]>): RouteNetwork {
  return {
    schema_version: 1,
    generated_at: '2026-12-20T03:30:00Z',
    source: 'Wikipedia (CC BY-SA 4.0)',
    airlines: { W6: 'Wizz Air', FR: 'Ryanair' },
    airports: {},
    routes,
  };
}

function index(airports: Record<string, (number | null)[]>): AirportIndex {
  return {
    schema_version: 1,
    run_id: '2026122100',
    activity: 'hiking',
    days: DAYS,
    airports: Object.fromEntries(
      Object.entries(airports).map(([iata, values]) => [
        iata,
        { index: values, best: values.map((_, i) => [40 + i, 10] as [number, number]) },
      ]),
    ),
  };
}

describe('stayScore', () => {
  it('weights the arrival and the return day by half', () => {
    expect(stayScore([40, 80, 80, 40])).toBe((40 / 2 + 80 + 80 + 40 / 2) / 3);
    expect(stayScore([60, 100])).toBe(80);
  });
});

describe('stayPredictability', () => {
  it('weighs like the score and skips the days without ensemble', () => {
    expect(stayPredictability([40, 80, 80, 40])).toBe(stayScore([40, 80, 80, 40]));
    expect(stayPredictability([90, 60, null])).toBe((90 / 2 + 60) / 1.5);
    expect(stayPredictability([null, null])).toBeNull();
  });
});

describe('joinDays', () => {
  it('continues the days, with no data where an airport is missing from one part', () => {
    const later: AirportIndex = {
      ...index({ BGY: [50, 60] }),
      days: ['2026-12-27', '2026-12-28'],
    };
    later.airports['BGY']!.predictability = [70, 65];
    const joined = joinDays(index({ BGY: [1, 2, 3, 4, 5, 6], CRL: [9, 9, 9, 9, 9, 9] }), later);
    expect(joined.days).toEqual([...DAYS, '2026-12-27', '2026-12-28']);
    expect(joined.airports['BGY']!.index).toEqual([1, 2, 3, 4, 5, 6, 50, 60]);
    expect(joined.airports['BGY']!.predictability).toEqual([...DAYS.map(() => null), 70, 65]);
    expect(joined.airports['CRL']!.index).toEqual([9, 9, 9, 9, 9, 9, null, null]);
    expect(joined.airports['CRL']!.best.slice(-2)).toEqual([null, null]);
  });

  it('is the free part alone while the rest is locked', () => {
    const free = index({ BGY: [1, 2, 3, 4, 5, 6] });
    expect(joinDays(free, undefined)).toBe(free);
  });
});

describe('isoWeekday', () => {
  it('counts from Monday (1) to Sunday (7)', () => {
    expect(isoWeekday('2026-12-21')).toBe(1);
    expect(isoWeekday('2026-12-27')).toBe(7);
  });
});

describe('rankTrips', () => {
  it('ranks destinations by their best stay within the forecast', () => {
    const trips = rankTrips(
      network({
        BUD: [
          { to: 'AGP', airline: 'W6' },
          { to: 'AGP', airline: 'FR' },
          { to: 'LTN', airline: 'W6' },
        ],
      }),
      index({ AGP: [50, 50, 90, 90, 90, 50], LTN: [30, 30, 30, 30, 30, 30] }),
      { from: 'BUD', nights: 2 },
    );

    expect(trips.map((t) => [t.to, t.depart, t.back])).toEqual([
      ['AGP', '2026-12-23', '2026-12-25'],
      ['LTN', '2026-12-21', '2026-12-23'], // egyenlő pontszámnál a korábbi indulás
    ]);
    expect(trips[0]).toMatchObject({
      score: 90,
      days: [90, 90, 90],
      predictability: null, // a reptéri fájlban nincs ENS
      airlines: ['W6', 'FR'],
      best: [42, 10], // a legjobb nap (holtversenyben az első) körzetének legjobb pontja
      confirmed: false,
      seasonal: false,
    });
  });

  it('departs only after the given day', () => {
    const net = network({ BUD: [{ to: 'AGP', airline: 'W6' }] });
    const idx = index({ AGP: [90, 90, 90, 40, 50, 60] });
    const query = { from: 'BUD', nights: 2 };
    expect(rankTrips(net, idx, query)[0]).toMatchObject({ depart: '2026-12-21' });
    expect(rankTrips(net, idx, { ...query, after: '2026-12-21' })[0]).toMatchObject({
      depart: '2026-12-22',
    });
    expect(rankTrips(net, idx, { ...query, after: '2026-12-24' })).toEqual([]);
  });

  it('departs and returns only on the days of the week with a flight', () => {
    // hétfőn, szerdán és pénteken repül
    const net = network({ BUD: [{ to: 'AGP', airline: 'W6', days: [1, 3, 5] }] });
    const idx = index({ AGP: [50, 60, 70, 80, 90, 95] });
    // 2 éjszakára hétfőn (vissza szerdán) vagy szerdán (vissza pénteken) indulhat; a szerdai a jobb
    expect(rankTrips(net, idx, { from: 'BUD', nights: 2 })[0]).toMatchObject({
      depart: '2026-12-23',
      back: '2026-12-25',
      confirmed: true,
    });
    // 3 éjszakára a hazaút csütörtökre, szombatra vagy hétfőre esne
    expect(rankTrips(net, idx, { from: 'BUD', nights: 3 })).toEqual([]);
  });

  it('keeps only the airlines that fly on the chosen days', () => {
    const trips = rankTrips(
      network({
        BUD: [
          { to: 'AGP', airline: 'W6', days: [3] }, // csak szerdán: pénteken nem hoz haza
          { to: 'AGP', airline: 'FR', days: [1, 2, 3, 4, 5, 6, 7] },
        ],
      }),
      index({ AGP: [10, 10, 90, 90, 90, 10] }),
      { from: 'BUD', nights: 2 },
    );
    expect(trips[0]).toMatchObject({ depart: '2026-12-23', airlines: ['FR'] });
  });

  it('respects announced start and end dates', () => {
    const trips = rankTrips(
      network({
        BUD: [
          { to: 'AGP', airline: 'W6', begins: '2026-12-23' },
          { to: 'LTN', airline: 'W6', ends: '2026-12-23' },
        ],
      }),
      index({ AGP: [90, 90, 10, 10, 10, 10], LTN: [10, 10, 30, 90, 90, 90] }),
      { from: 'BUD', nights: 1 },
    );
    expect(trips.find((t) => t.to === 'AGP')?.depart).toBe('2026-12-23');
    expect(trips.find((t) => t.to === 'LTN')?.back).toBe('2026-12-23');
  });

  it('leaves out a seasonal route the known schedule of the origin does not list', () => {
    const routes = {
      BUD: [
        { to: 'AGP', airline: 'W6', days: [1, 2, 3, 4, 5, 6, 7] },
        { to: 'CFU', airline: 'W6', seasonal: true as const },
        { to: 'LTN', airline: 'FR' }, // egész éves, napok nélkül: ismeretlen, de marad
      ],
      VIE: [{ to: 'CFU', airline: 'FR', seasonal: true as const }], // a VIE menetrendje ismeretlen
    };
    const airports = {
      AGP: [50, 50, 50, 50, 50, 50],
      CFU: [99, 99, 99, 99, 99, 99],
      LTN: [40, 40, 40, 40, 40, 40],
    };

    const fromBud = rankTrips(network(routes), index(airports), { from: 'BUD', nights: 2 });
    expect(fromBud.map((t) => [t.to, t.confirmed])).toEqual([
      ['AGP', true],
      ['LTN', false],
    ]);
    const fromVie = rankTrips(network(routes), index(airports), { from: 'VIE', nights: 2 });
    expect(fromVie[0]).toMatchObject({ to: 'CFU', seasonal: true, confirmed: false });
  });

  it('skips stays with a day without forecast and destinations without an index', () => {
    const trips = rankTrips(
      network({
        BUD: [
          { to: 'AGP', airline: 'W6' },
          { to: 'XXX', airline: 'W6' },
        ],
      }),
      index({ AGP: [90, null, 90, 50, 50, 50] }),
      { from: 'BUD', nights: 2 },
    );
    expect(trips.map((t) => [t.to, t.depart])).toEqual([['AGP', '2026-12-23']]);
  });

  it('keeps only the destinations with every wanted tag', () => {
    const net = network({
      BUD: [
        { to: 'AGP', airline: 'W6' },
        { to: 'LTN', airline: 'W6' },
      ],
    });
    net.airports = {
      AGP: {
        name: 'Málaga',
        city: 'Málaga',
        country: 'ES',
        lat: 36.7,
        lon: -4.5,
        tags: ['beach', 'hiking'],
      },
      LTN: {
        name: 'Luton',
        city: 'London',
        country: 'GB',
        lat: 51.9,
        lon: -0.4,
        tags: ['sightseeing'],
      },
    };
    const days = index({ AGP: [50, 50, 50, 50, 50, 50], LTN: [60, 60, 60, 60, 60, 60] });
    const ranked = (tags: TripQuery['tags']) =>
      rankTrips(net, days, { from: 'BUD', nights: 2, tags }).map((t) => t.to);

    expect(ranked(undefined)).toEqual(['LTN', 'AGP']);
    expect(ranked(['hiking'])).toEqual(['AGP']);
    expect(ranked(['hiking', 'beach'])).toEqual(['AGP']);
    expect(ranked(['hiking', 'sightseeing'])).toEqual([]);
  });

  it('finds nothing for a stay longer than the forecast or from an unknown airport', () => {
    const net = network({ BUD: [{ to: 'AGP', airline: 'W6' }] });
    const idx = index({ AGP: [90, 90, 90, 90, 90, 90] });
    expect(rankTrips(net, idx, { from: 'BUD', nights: 6 })).toEqual([]);
    expect(rankTrips(net, idx, { from: 'ZZZ', nights: 2 })).toEqual([]);
  });
});
