import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { latestJsonSchema, Manifest, manifestJsonSchema } from './manifest.js';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

describe('manifest contract', () => {
  it('accepts the example manifest', () => {
    expect(Manifest.safeParse(read('../examples/manifest.json')).error).toBeUndefined();
  });

  it('rejects a layer outside free/ and premium/', () => {
    const manifest = read('../examples/manifest.json') as Manifest;
    manifest.layers[0]!.path = 'runs/2026120900/x.pmtiles';
    expect(Manifest.safeParse(manifest).success).toBe(false);
  });

  it('committed JSON Schemas match the Zod schemas (run `pnpm schemas` after a change)', () => {
    expect(read('../schemas/manifest.schema.json')).toEqual(manifestJsonSchema());
    expect(read('../schemas/latest.schema.json')).toEqual(latestJsonSchema());
  });
});
