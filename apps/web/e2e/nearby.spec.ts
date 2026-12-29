import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MountainIndex } from '@meteojoy/contracts';
import { type Page, expect, test } from '@playwright/test';
import { rangesAround } from '../src/app/features/trips/nearby';
import { stubApi } from './api';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=5';
const BUDAPEST = 'o=47.5,19.04';
const SAMPLE = JSON.parse(
  readFileSync(join(__dirname, '../sample-run/free/runs/2026120900/mountains/hiking.json'), 'utf8'),
) as MountainIndex;
const NEAR = rangesAround(SAMPLE, { lat: 47.5, lon: 19.04 }, 300);

const panel = (page: Page) => page.locator('mj-nearby-page');
const names = (page: Page) => panel(page).locator('.results .name');
const place = (name: string, lat: number, lon: number) => ({
  id: 'node/1',
  name,
  detail: 'Hungary',
  lat,
  lon,
  kind: 'place=city',
});

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await stubApi(page);
  await page.route('**/api/places/nearest?*', (route) =>
    route.fulfill({ json: { place: place('Budapest', 47.5, 19.04), within: true } }),
  );
  await page.clock.setFixedTime('2026-12-09T10:00:00Z');
});

test('ranks the nearby ranges by the day of the map', async ({ page }) => {
  await page.goto(`/nearby?${MAP}&${BUDAPEST}&r=300`);
  const rows = panel(page).locator('.results > li');
  await expect(rows).toHaveCount(NEAR.length, { timeout: 30_000 });
  await expect(page.locator('.mj-trip-marker')).toHaveCount(await rows.count());
  await expect(panel(page).getByRole('combobox', { name: 'From' })).toHaveValue('Budapest');
  await expect(panel(page).getByRole('link', { name: /by range/ })).toHaveAttribute('href', '/en/');

  const byName = new Map(NEAR.map((r) => [r.name.en, r.index]));
  const values = async (day: number) =>
    (await names(page).allTextContents()).map((name) => byName.get(name)![day]!);
  const descending = (list: number[]) => [...list].sort((a, b) => b - a);
  expect(await values(0)).toEqual(descending(await values(0)));

  // a nap közös a térképével
  await panel(page).getByRole('button', { name: 'Thursday, December 10' }).click();
  await expect(page).toHaveURL(/[?&]d=2026-12-10/);
  await expect
    .poll(async () => (await values(1))[0])
    .toBe(Math.max(...[...byName.values()].map((index) => index[1]!)));
  expect(await values(1)).toEqual(descending(await values(1)));
});

test('limits the distance and keeps the state in the URL', async ({ page }) => {
  await page.goto(`/nearby?${MAP}&${BUDAPEST}&r=300`);
  const rows = panel(page).locator('.results > li');
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  const all = await rows.count();
  await panel(page).getByRole('slider', { name: 'Distance' }).fill('100');
  await expect(page).toHaveURL(/[?&]r=100/);
  await expect.poll(() => rows.count()).toBeLessThan(all);
  for (const text of await panel(page).locator('.results .meta').allTextContents())
    expect(parseInt(text)).toBeLessThanOrEqual(100);
});

test('a chosen starting point stays between the tabs', async ({ page }) => {
  await page.route('**/api/places/search?*', (route) =>
    route.fulfill({ json: { places: [place('Pécs', 46.0763, 18.2281)] } }),
  );
  await page.goto(`/nearby?${MAP}`);
  const from = panel(page).getByRole('combobox', { name: 'From' });
  await expect(from).toHaveValue('Budapest', { timeout: 30_000 });
  // a félbehagyott keresés után a mező újra a kiindulópontot mutatja
  await from.fill('xyz');
  await from.blur();
  await expect(from).toHaveValue('Budapest');

  await from.fill('pecs');
  await panel(page).getByRole('option', { name: /Pécs/ }).click();
  await expect(page).toHaveURL(/[?&]o=46\.08,18\.23/);
  await expect(names(page)).toContainText(['Mecsek']);

  await panel(page).getByRole('link', { name: 'By plane' }).click();
  // a panel kódja most töltődik le; terhelt gépen, CPU-n futó WebGL mellett ez 5 s is lehet
  await expect(page).toHaveURL(/\/trips\?.*from=[A-Z]{3}/, { timeout: 15_000 });
  await expect(page).not.toHaveURL(/[?&](o|r)=/);
  await page.getByRole('link', { name: 'Nearby' }).click();
  await expect(from).toHaveValue('Pécs');
  await expect(page).toHaveURL(/[?&]o=46\.08,18\.23/);
  await expect(page).not.toHaveURL(/[?&](from|n)=/);
});

test('on a phone a range opens on the map and the list steps aside', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/nearby?${MAP}&${BUDAPEST}`);
  const first = panel(page).locator('.results button').first();
  await first.click({ timeout: 30_000 });
  await expect(page).toHaveURL(/[?&]p=/);
  await expect(first).toBeHidden();
  await expect(panel(page).locator('.summary')).toContainText('Budapest, 150 km');
  await panel(page).getByRole('button', { name: 'List' }).click();
  await expect(first).toBeVisible();
});

test('says when no range is near', async ({ page }) => {
  await page.goto(`/nearby?${MAP}&o=51.5,-0.12`);
  await expect(panel(page).getByText(/No mountain range on the list/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator('.mj-trip-marker')).toHaveCount(0);
});
