import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Manifest } from '@meteojoy/contracts';
import { expect, test } from '@playwright/test';
import { PMTiles } from 'pmtiles';
import { locate, readPoint } from '../src/app/core/data/points';
import { FileSource, SAMPLE, indexAt } from './reference';

/**
 * A pontcsomag és a térkép ugyanazt mondja: a pontra olvasott index (teljes pontosság, a rácsból
 * bilineárisan) és a csempéből olvasott index (8 bit, Mercator-mintavétel után bilineárisan)
 * egyezik. Böngésző nélkül, a `sample-run` adatán.
 */
const manifest = JSON.parse(
  readFileSync(join(SAMPLE, 'free/runs/2026120900/manifest.json'), 'utf8'),
) as Manifest;
const points = manifest.points!;
const pack = points.packs.find((p) => p.access === 'free')!;
const archive = new PMTiles(new FileSource(join(SAMPLE, pack.path)));

async function packAt(lat: number, lon: number, field: string, time: number) {
  const at = locate(points, lat, lon);
  if (!at) return null;
  const tile = await archive.getZxy(points.zoom, at.x, at.y);
  return tile ? (readPoint(points, pack, tile.data, at).values.get(field)?.[time] ?? null) : null;
}

const layer = (type: 'day' | 'hour', id: string) =>
  manifest.layers.find((l) => l.id === `hiking/${type}/${id}`)!.path;

// a minta területén egyenletesen, a széleken kívül
const SPOTS = Array.from({ length: 6 * 10 }, (_, k) => [
  45.9 + 0.5 * Math.floor(k / 10),
  16.3 + 0.65 * (k % 10),
]);

for (const [type, id, field, time] of [
  ['day', pack.days[0]!, 'hiking/day_mean', 0],
  ['hour', '2026-12-09T12', 'hiking/index', pack.steps.indexOf('2026-12-09T12:00:00Z')],
] as const) {
  test(`the point pack matches the map tiles (${type} ${id})`, async () => {
    let compared = 0;
    for (const [lat, lon] of SPOTS) {
      const fromPack = await packAt(lat!, lon!, field, time);
      const fromTile = await indexAt(layer(type, id), lon!, lat!).catch(() => null);
      if (fromPack === null || fromTile === null) continue; // tenger vagy part
      expect(Math.abs(fromPack - fromTile), `${lat}, ${lon}`).toBeLessThanOrEqual(1.5);
      compared++;
    }
    expect(compared).toBeGreaterThan(30);
  });
}
