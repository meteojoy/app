import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Latest, Manifest } from './manifest.js';
import {
  AirportIndex,
  airportIndexJsonSchema,
  MountainIndex,
  mountainIndexJsonSchema,
  mountainMonthsJsonSchema,
  RouteAirport,
  RouteNetwork,
  routeNetworkJsonSchema,
} from './trips.js';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

describe('trips contract', () => {
  it('committed JSON Schema matches the Zod schema (run `pnpm schemas` after a change)', () => {
    expect(read('../schemas/trips.schema.json')).toEqual(airportIndexJsonSchema());
  });

  it('accepts the airport index files of the sample run', () => {
    const latest = Latest.parse(read('../../../apps/web/sample-run/free/latest.json'));
    const manifest = Manifest.parse(read(`../../../apps/web/sample-run/${latest.manifest}`));
    expect(manifest.trips?.length).toBeGreaterThan(0);
    for (const file of manifest.trips ?? []) {
      const trips = AirportIndex.parse(read(`../../../apps/web/sample-run/${file.path}`));
      expect(trips.activity).toBe(file.activity);
      for (const days of Object.values(trips.airports)) {
        expect(days.index).toHaveLength(trips.days.length);
        expect(days.best).toHaveLength(trips.days.length);
      }
    }
  });

  it('rejects a lower-case airport code', () => {
    const trips = {
      schema_version: 1,
      run_id: '2026120900',
      activity: 'hiking',
      days: ['2026-12-09'],
      airports: { bud: { index: [60], best: [[47.9, 19.9]] } },
    };
    expect(AirportIndex.safeParse(trips).success).toBe(false);
  });
});

describe('mountain months contract', () => {
  it('committed JSON Schema matches the Zod schema (run `pnpm schemas` after a change)', () => {
    expect(read('../schemas/mountain-months.schema.json')).toEqual(mountainMonthsJsonSchema());
  });
});

describe('mountains contract', () => {
  it('committed JSON Schema matches the Zod schema (run `pnpm schemas` after a change)', () => {
    expect(read('../schemas/mountains.schema.json')).toEqual(mountainIndexJsonSchema());
  });

  it('accepts the mountain index files of the sample run', () => {
    const latest = Latest.parse(read('../../../apps/web/sample-run/free/latest.json'));
    const manifest = Manifest.parse(read(`../../../apps/web/sample-run/${latest.manifest}`));
    expect(manifest.mountains?.length).toBeGreaterThan(0);
    for (const file of manifest.mountains ?? []) {
      const index = MountainIndex.parse(read(`../../../apps/web/sample-run/${file.path}`));
      expect(index.activity).toBe(file.activity);
      for (const range of Object.values(index.mountains)) {
        expect(range.index).toHaveLength(index.days.length);
        expect(range.best).toHaveLength(index.days.length);
      }
    }
  });
});

describe('routes contract', () => {
  it('committed JSON Schema matches the Zod schema (run `pnpm schemas` after a change)', () => {
    expect(read('../schemas/routes.schema.json')).toEqual(routeNetworkJsonSchema());
  });

  it('accepts the routes file of the sample run, with every airport described', () => {
    const network = RouteNetwork.parse(read('../../../apps/web/sample-run/free/trips/routes.json'));
    for (const [from, routes] of Object.entries(network.routes)) {
      expect(network.airports[from]).toBeDefined();
      for (const route of routes) {
        expect(network.airports[route.to]).toBeDefined();
        expect(network.airlines[route.airline]).toBeDefined();
      }
    }
  });

  it('allows at most three known tags on an airport', () => {
    const airport = { name: 'Málaga', city: 'Málaga', country: 'ES', lat: 36.67, lon: -4.5 };
    const tags = (tags: string[]) => RouteAirport.safeParse({ ...airport, tags }).success;
    expect(tags(['beach', 'hiking'])).toBe(true);
    expect(tags(['surf', 'beach', 'hiking'])).toBe(true);
    expect(tags(['surf', 'beach', 'hiking', 'sailing'])).toBe(false);
    expect(tags(['skiing'])).toBe(false);
    expect(tags([])).toBe(false);
  });

  it('rejects a seasonal flag other than true', () => {
    const route = { to: 'AGP', airline: 'W6', seasonal: false };
    expect(RouteNetwork.shape.routes.safeParse({ BUD: [route] }).success).toBe(false);
  });
});
