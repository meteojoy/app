import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { History, Manifest } from '@meteojoy/contracts';
import { expect, test } from '@playwright/test';
import { PMTiles } from 'pmtiles';
import { locate, readPoint } from '../src/app/core/data/points';
import { stubApi } from './api';
import { FileSource, SAMPLE, indexAt } from './reference';

/**
 * A pontcsomag és a térkép ugyanazt mondja: a pontra olvasott index (teljes pontosság, a rácsból
 * bilineárisan) és a csempéből olvasott index (8 bit, Mercator-mintavétel után bilineárisan)
 * egyezik, a csempe újramintavételezésének korlátján belül (`tolerance`). Böngésző nélkül, a
 * `sample-run` adatán.
 */
const manifest = JSON.parse(
  readFileSync(join(SAMPLE, 'free/runs/2026120900/manifest.json'), 'utf8'),
) as Manifest;
const points = manifest.points!;
const pack = points.packs.find((p) => p.access === 'free' && p.activity === 'hiking')!;
const archive = new PMTiles(new FileSource(join(SAMPLE, pack.path)));

async function packAt(lat: number, lon: number, field: string, time: number) {
  const at = locate(points, lat, lon);
  if (!at) return null;
  const tile = await archive.getZxy(points.zoom, at.x, at.y);
  return tile ? (readPoint(points, pack, tile.data, at).values.get(field)?.[time] ?? null) : null;
}

/**
 * A megengedett eltérés egy pontban. A csempe a rács bilineáris mezőjét z4-en (`indexAt`, kb.
 * 0,088°-os pixelekre) mintavételezi újra, és ezt a térkép még egyszer bilineárisan interpolálja.
 * Ez a rácsvonalak törésein tér el a rácsértéktől, irányonként legfeljebb törés × (pixel / rácsköz)
 * / 4-gyel (északi irányban a Mercator-pixel cos φ-szer rövidebb). Ehhez jön a csempe 8 bites
 * kerekítése (fél lépés: 0,2). A törés a pont cellájának két-két rácsvonalán mért második
 * differencia. Egy fél pixeles eltolást ez a tűrés is elkap, egy meredek mezőt nem büntet.
 */
async function tolerance(lat: number, lon: number, field: string, time: number) {
  const { north, west, step } = points.grid;
  const [i, j] = [Math.floor((north - lat) / step), Math.floor((lon - west) / step)];
  const around = [-1, 0, 1, 2];
  const f = await Promise.all(
    around.map((r) =>
      Promise.all(
        around.map((c) => packAt(north - (i + r) * step, west + (j + c) * step, field, time)),
      ),
    ),
  );
  if (f.flat().includes(null)) return null; // a part mellett a hiányzó sarkok mást súlyoznak
  const v = f as number[][];
  let kinkLon = 0;
  let kinkLat = 0;
  for (const a of [1, 2]) {
    for (const b of [1, 2]) {
      kinkLon = Math.max(kinkLon, Math.abs(v[a]![b - 1]! - 2 * v[a]![b]! + v[a]![b + 1]!));
      kinkLat = Math.max(kinkLat, Math.abs(v[a - 1]![b]! - 2 * v[a]![b]! + v[a + 1]![b]!));
    }
  }
  const pixel = 360 / (256 * 2 ** 4) / step;
  return 0.25 + (pixel / 4) * (kinkLon + kinkLat * Math.cos((lat * Math.PI) / 180));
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
      const allowed = await tolerance(lat!, lon!, field, time);
      if (fromPack === null || fromTile === null || allowed === null) continue; // tenger vagy part
      expect.soft(Math.abs(fromPack - fromTile), `${lat}, ${lon}`).toBeLessThanOrEqual(allowed);
      compared++;
    }
    expect(compared).toBeGreaterThan(30);
  });
}

test('the chart of the past year loads the pack of the chosen activity only', async ({ page }) => {
  await stubApi(page);
  const history = JSON.parse(
    readFileSync(join(SAMPLE, 'free/history/latest.json'), 'utf8'),
  ) as History;
  const { fields, packs } = history.points;
  const [field, past] = [fields.find((f) => f.activity === 'hiking')!, packs[0]!];
  const split: History = {
    ...history,
    points: {
      ...history.points,
      fields: [{ ...field, id: 'cycling/index', activity: 'cycling' }, field],
      packs: [
        { ...past, activity: 'cycling', path: 'free/history/cycling.pmtiles' },
        { ...past, activity: 'hiking' },
      ],
    },
  };
  await page.route('**/free/history/latest.json', (r) => r.fulfill({ json: split }));
  const loaded: string[] = [];
  page.on('request', (r) => {
    const file = /history\/(.+\.pmtiles)/.exec(r.url())?.[1];
    if (file) loaded.push(file);
  });

  await page.goto('/?a=hiking&d=2026-12-09T12&lat=47.15&lon=19.5&z=8&p=47.5,20.3');
  await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
  await page.locator('mj-year-chart').scrollIntoViewIfNeeded({ timeout: 30_000 });
  await expect(page.locator('mj-year-chart canvas')).toBeVisible({ timeout: 30_000 });
  expect(new Set(loaded)).toEqual(new Set([past.path.split('/').at(-1)]));
});
