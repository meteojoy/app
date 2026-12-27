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

/** A csíkok színéhez (--mj-thunder, #b00020) közeli képpontok aránya a térkép szabad részén. */
async function stripeShare(page: Page): Promise<number> {
  const box = (await page.locator('.map').boundingBox())!;
  const clip = {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2 - 60,
    width: 120,
    height: 120,
  };
  const { data, channels, width, height } = decodePng(await page.screenshot({ clip }));
  let hits = 0;
  for (let i = 0; i < data.length; i += channels) {
    if (data[i]! > 140 && data[i]! < 215 && data[i + 1]! < 70 && data[i + 2]! < 90) hits++;
  }
  return hits / (width * height);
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
  await expect(page.locator('mj-legend')).toContainText('Not a weather warning.');

  await page.locator('summary', { hasText: 'Layers' }).click();
  await page.getByRole('checkbox', { name: 'Chance of thunder' }).uncheck();
  await expect.poll(() => stripeShare(page)).toBe(0);
  await expect(page.locator('mj-legend')).not.toContainText('Not a weather warning.');
  expect(errors).toEqual([]);
});

test('fades out towards a day without a thunder layer', async ({ page }) => {
  await page.goto(`/?a=hiking&d=2026-12-10&${VIEW}`);
  await expect(page.locator('mj-legend')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('mj-legend')).not.toContainText('thunder');
  expect(await stripeShare(page)).toBe(0);
});
