import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { SAMPLE, decodePng } from './reference';
import { stubApi } from './api';

const RUN = 'free/runs/2026120900';
const VIEW = 'lat=47.15&lon=19.5&z=6';
/** Üres, fehér alaptérkép: az eredmény hálózatfüggetlen. */
const BLANK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }],
};

/**
 * A decemberi mintában nincs zivatar, ezért az első nap zivatarrétege itt maga az index-csempe,
 * felezve: 50 pont helyett 25%. Így a rajzolás valódi adattal, külön minta nélkül ellenőrizhető.
 */
test.beforeEach(async ({ page }) => {
  await stubApi(page);
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: BLANK_STYLE }));
  const manifest = JSON.parse(await readFile(join(SAMPLE, RUN, 'manifest.json'), 'utf8'));
  const day = manifest.layers.find((l: { id: string }) => l.id === 'hiking/day/2026-12-09');
  manifest.layers = manifest.layers.filter((l: { kind: string }) => l.kind !== 'raw');
  manifest.layers.push({
    ...day,
    id: 'thunder/day/2026-12-09',
    kind: 'raw',
    activity: undefined,
    variable: 'thunder',
    encoding: { scale: 0.5, offset: 0, nodata: 255, unit: '%' },
  });
  await page.route('**/manifest.json', (r) => r.fulfill({ json: manifest }));
});

type Rgb = readonly [number, number, number];
const isThunder = ([r, g, b]: Rgb) => r > 140 && r < 215 && g < 70 && b < 90;
/** A --mj-warning (#1f4fd8) közelében; a fél átlátszó csík a sárgás indexszel keveredik. */
const isWarning = ([r, g, b]: Rgb) => b > r + 40 && b > g + 20;

/** A csíkok színéhez közeli képpontok a térkép szabad részén, soronként. */
async function stripeMask(page: Page, like: (pixel: Rgb) => boolean): Promise<boolean[][]> {
  const box = (await page.locator('.map').boundingBox())!;
  const clip = {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2 - 60,
    width: 120,
    height: 120,
  };
  const { data, channels, width, height } = decodePng(await page.screenshot({ clip }));
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const i = (y * width + x) * channels;
      return like([data[i]!, data[i + 1]!, data[i + 2]!]);
    }),
  );
}

/** A csíkok színéhez közeli képpontok aránya. */
async function stripeShare(page: Page, like: (pixel: Rgb) => boolean = isThunder) {
  const pixels = (await stripeMask(page, like)).flat();
  return pixels.filter(Boolean).length / pixels.length;
}

/** A csíkok képpontjainak mekkora része marad csíkon, ha a kép `dx`, `dy` képponttal eltolódik. */
async function overlap(page: Page, like: (pixel: Rgb) => boolean, dx: number, dy: number) {
  const mask = await stripeMask(page, like);
  const hits = mask.flatMap((row, y) =>
    row.flatMap((hit, x) => (hit ? [mask[y + dy]?.[x + dx]] : [])),
  );
  const inside = hits.filter((hit) => hit !== undefined);
  return inside.filter(Boolean).length / inside.length;
}

test('draws the chance of thunder as stripes over the index and switches it off', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`/?a=hiking&d=2026-12-09&${VIEW}`);
  // csíkok, nem egybefüggő folt: köztük az index színe látszik
  await expect.poll(() => stripeShare(page), { timeout: 30_000 }).toBeGreaterThan(0.1);
  expect(await stripeShare(page)).toBeLessThan(0.6);
  // ferdék, mint a jelmagyarázatban (/): a csík mentén eltolva csíkon maradnak, függőlegesen nem
  expect(await overlap(page, isThunder, 5, -5)).toBeGreaterThan(0.8);
  expect(await overlap(page, isThunder, 0, -5)).toBeLessThan(0.5);
  await expect(page.locator('mj-legend')).toContainText('Not a weather warning.');

  await page.locator('summary', { hasText: 'Layers' }).click();
  await page.getByRole('checkbox', { name: 'Chance of thunder' }).uncheck();
  await expect.poll(() => stripeShare(page)).toBe(0);
  await expect(page.locator('mj-legend')).not.toContainText('Not a weather warning.');
  expect(errors).toEqual([]);
});

test('draws the warning of the activity as blue stripes with its own text', async ({ page }) => {
  // a figyelmeztetés rétege is az index-csempe, kétszerezve: 50 ponttól 100%
  const manifest = JSON.parse(await readFile(join(SAMPLE, RUN, 'manifest.json'), 'utf8'));
  const day = manifest.layers.find((l: { id: string }) => l.id === 'hiking/day/2026-12-09');
  manifest.activities[0].warning = { hu: 'Jeges út lehet', en: 'Roads may be icy' };
  manifest.layers.push({
    ...day,
    id: 'hiking/warning/day/2026-12-09',
    kind: 'warning',
    encoding: { scale: 2, offset: 0, nodata: 255, unit: '%' },
  });
  await page.route('**/manifest.json', (r) => r.fulfill({ json: manifest }));
  await page.goto(`/?a=hiking&d=2026-12-09&${VIEW}`);
  await expect.poll(() => stripeShare(page, isWarning), { timeout: 30_000 }).toBeGreaterThan(0.03);
  const legend = page.locator('mj-legend');
  await expect(legend).toContainText('Blue stripes: Roads may be icy');
  await expect(legend).toContainText('Not a weather warning.');

  await page.locator('summary', { hasText: 'Layers' }).click();
  await page.getByRole('checkbox', { name: 'Separate danger' }).uncheck();
  await expect.poll(() => stripeShare(page, isWarning)).toBe(0);
  await expect(legend).not.toContainText('Roads may be icy');
});

test('fades out towards a day without a thunder layer', async ({ page }) => {
  await page.goto(`/?a=hiking&d=2026-12-10&${VIEW}`);
  await expect(page.locator('mj-legend')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('mj-legend')).not.toContainText('thunder');
  expect(await stripeShare(page)).toBe(0);
});
