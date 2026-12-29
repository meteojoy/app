import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Extremes, extremesJsonSchema } from './extremes.js';
import { Latest, Manifest } from './manifest.js';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

describe('extremes contract', () => {
  it('committed JSON Schema matches the Zod schema (run `pnpm schemas` after a change)', () => {
    expect(read('../schemas/extremes.schema.json')).toEqual(extremesJsonSchema());
  });

  it('accepts the extremes of the sample run', () => {
    const latest = Latest.parse(read('../../../apps/web/sample-run/free/latest.json'));
    const manifest = Manifest.parse(read(`../../../apps/web/sample-run/${latest.manifest}`));
    expect(manifest.extremes?.length).toBeGreaterThan(0);
    for (const file of manifest.extremes ?? []) {
      const extremes = Extremes.parse(read(`../../../apps/web/sample-run/${file.path}`));
      expect(extremes.activity).toBe(file.activity);
      for (const area of [extremes.all, ...Object.values(extremes.countries)])
        expect(area.index).toHaveLength(extremes.days.length);
    }
  });
});
