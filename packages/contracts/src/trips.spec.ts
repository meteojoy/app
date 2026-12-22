import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Latest, Manifest } from './manifest.js';
import { AirportIndex, airportIndexJsonSchema } from './trips.js';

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
