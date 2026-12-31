import { describe, expect, it } from 'vitest';
import { PremiumPath } from './premium.ts';

describe('PremiumPath', () => {
  it.each([
    'premium/runs/2026123100/points.pmtiles',
    'premium/runs/2026123100/hiking/predictability/hour/2027-01-06T00.pmtiles',
    'premium/runs/2026123100/trips/hiking.json',
  ])('accepts the files of a run: %s', (path) => {
    expect(PremiumPath.safeParse(path).success).toBe(true);
  });

  it.each([
    'free/runs/2026123100/points.pmtiles',
    'archive/2026123100.nc',
    'premium/runs/2026123100/../../../archive/x.json',
    'premium/runs/2026123100/points.pmtiles?x=1',
    'premium/runs/2026123100/%2e%2e/x.json',
    '/premium/runs/2026123100/points.pmtiles',
  ])('rejects anything else in the bucket: %s', (path) => {
    expect(PremiumPath.safeParse(path).success).toBe(false);
  });
});
