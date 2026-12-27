import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Layer, Manifest } from '@meteojoy/contracts';
import { type Page, expect, test } from '@playwright/test';
import { stubApi } from './api';
import { SAMPLE, decodePng, indexAt, indexColor, overWhite, project } from './reference';

const RUN = 'free/runs/2026120900';
const VIEW = { lon: 19.5, lat: 47.15, z: 8 };
const DAYS = ['2026-12-09', '2026-12-10'] as const;
const BOUNDS: [number, number, number, number] = [17, 46, 20, 48.3];
const INSIDE: [number, number] = [19.7, 47.0];
const OUTSIDE: [number, number] = [20.4, 47.2];
const BUTTON = { name: 'Alps: detailed 2 km forecast' };
const BLANK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }],
};

const sample = async (): Promise<Manifest> =>
  JSON.parse(await readFile(join(SAMPLE, RUN, 'manifest.json'), 'utf8'));

/**
 * A magyar mintának nincs részletes régiója. Itt a „régió” maga a minta, felcserélt napokkal: ahol
 * a részletes réteg látszik, ott az első napon a második nap színe és száma van.
 */
async function stubRegion(page: Page): Promise<void> {
  const manifest = await sample();
  const swap = (layer: Layer): Layer => {
    const { time } = layer;
    if (time.type !== 'day') return layer;
    const other = manifest.layers.find(
      (l) => l.kind === layer.kind && l.time.type === 'day' && l.time.date !== time.date,
    );
    return { ...layer, path: other!.path };
  };
  const points = manifest.points!;
  const region: Manifest = {
    ...manifest,
    layers: manifest.layers.map(swap),
    points: {
      ...points,
      packs: points.packs.map((pack) => ({ ...pack, days: [...pack.days].reverse() })),
    },
  };
  const path = `${RUN}/alps/manifest.json`;
  await page.route('**/2026120900/manifest.json', (r) =>
    r.fulfill({
      json: {
        ...manifest,
        regions: [{ id: 'alps', model: 'icon-ch2', bounds: BOUNDS, manifest: path }],
      } satisfies Manifest,
    }),
  );
  await page.route(`**/${path}`, (r) => r.fulfill({ json: region }));
}

test.beforeEach(async ({ page }) => {
  await stubApi(page);
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: BLANK_STYLE }));
});

const url = (z = VIEW.z) => `/?a=hiking&d=${DAYS[0]}&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${z}`;

/** Az index színe a nap csempéiből, a bizonytalanság átlátszóságával, fehér háttéren. */
async function colorOf(day: string, [lon, lat]: [number, number]): Promise<number[]> {
  const p = await indexAt(`${RUN}/hiking/predictability/day/${day}.pmtiles`, lon, lat);
  const value = await indexAt(`${RUN}/hiking/day/${day}.pmtiles`, lon, lat);
  return overWhite(await indexColor(value), (0.5 + (0.5 * p) / 100) ** (1 / 2.2));
}

/** A legnagyobb eltérés a várt színtől a pont pixelén. */
async function difference(page: Page, point: [number, number], expected: number[]) {
  const box = (await page.locator('.map').boundingBox())!;
  const [x, y] = project(...point, { ...VIEW, width: box.width, height: box.height });
  const image = decodePng(
    await page.screenshot({ clip: { x: box.x + x, y: box.y + y, width: 1, height: 1 } }),
  );
  return Math.max(...expected.map((c, i) => Math.abs(c - image.data[i]!)));
}

test('offers the detailed region and swaps the index inside its bounds only', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await stubRegion(page);
  const [normal, detailed] = [await colorOf(DAYS[0], INSIDE), await colorOf(DAYS[1], INSIDE)];
  // a próba csak akkor ér valamit, ha a két nap színe eltér
  expect(Math.max(...normal.map((c, i) => Math.abs(c - detailed[i]!)))).toBeGreaterThan(12);

  await page.goto(url());
  const button = page.getByRole('button', BUTTON);
  await expect(button).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 });
  await expect.poll(() => difference(page, INSIDE, normal), { timeout: 30_000 }).toBeLessThan(5);

  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  // nem keveredik a kettő: a normál réteg kimarad a részletes alól
  await expect.poll(() => difference(page, INSIDE, detailed), { timeout: 30_000 }).toBeLessThan(5);
  expect(await difference(page, OUTSIDE, await colorOf(DAYS[0], OUTSIDE))).toBeLessThan(5);

  // a buborék a térkép számát mutatja
  const box = (await page.locator('.map').boundingBox())!;
  const [x, y] = project(...INSIDE, { ...VIEW, width: box.width, height: box.height });
  await page.locator('.map').click({ position: { x, y } });
  const value = page.locator('.mj-popup mj-point-summary .value');
  await expect(value).toHaveText(/^\d+$/, { timeout: 15_000 });
  const expected = await indexAt(`${RUN}/hiking/day/${DAYS[1]}.pmtiles`, ...INSIDE);
  expect(Math.abs(Number(await value.textContent()) - expected)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('offers the region only when the view has moved there', async ({ page }) => {
  await stubRegion(page);
  await page.goto(url(5));
  const layers = page.locator('summary', { hasText: 'Layers' });
  await layers.click({ timeout: 30_000 });
  // a rétegválasztóban messziről is bekapcsolható
  await expect(page.getByRole('checkbox', { name: 'Detailed Alps' })).not.toBeChecked();
  await expect(page.getByRole('button', BUTTON)).toHaveCount(0);

  await page.goto(url(8));
  await expect(page.getByRole('button', BUTTON)).toBeVisible({ timeout: 30_000 });
});

test('a run without a detailed region does not mention it', async ({ page }) => {
  await page.goto(url());
  await page.locator('summary', { hasText: 'Layers' }).click({ timeout: 30_000 });
  await expect(page.getByRole('checkbox', { name: 'Peaks' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Detailed Alps' })).toHaveCount(0);
  await expect(page.getByRole('button', BUTTON)).toHaveCount(0);
});
