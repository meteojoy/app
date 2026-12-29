import { type Page, expect, test } from '@playwright/test';
import { stubApi } from './api';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=5';
const KEKES = { lat: 47.873, lon: 20.008, name: 'Kékes', elevation: 1014 };
const PECS = { lat: 46.076, lon: 18.228, near: 'Pécs' };
const LAKE = { lat: 47.2, lon: 19.1, name: 'Lake' };

const panel = (page: Page) => page.locator('mj-favorites-page');
const rows = (page: Page) => panel(page).locator('.results > li');
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });
const star = (page: Page) => page.getByRole('button', { name: 'Favourite place', exact: true });

/** A már elmentett kedvencek; csak az első betöltéskor, hogy a teszt közben törölt ne térjen vissza. */
const save = (page: Page, places: object[]) =>
  page.addInitScript((value) => {
    if (!localStorage.getItem('mj-favorites')) localStorage.setItem('mj-favorites', value);
  }, JSON.stringify(places));

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await stubApi(page);
  // a térkép repülés helyett ugrik: a CPU-s WebGL-lel az animációk elvinnék a teszt idejét
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime('2026-12-09T10:00:00Z');
});

test('a starred place is on the list, also after a reload', async ({ page }) => {
  test.slow(); // kétszer tölti be a térképet
  await page.route('**/api/places/nearest?*', (route) =>
    route.fulfill({ json: { place: { name: 'Pécs' }, within: true } }),
  );
  await page.goto(`/?${MAP}&p=${PECS.lat},${PECS.lon}`);
  await expect(page.locator('mj-point-summary h2')).toContainText('Pécs', { timeout: 30_000 });
  await expect(star(page)).toHaveAttribute('aria-pressed', 'false');
  await star(page).click();
  await expect(star(page)).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(star(page)).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: 'Favourite places' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).locator('.name')).toHaveText('Pécs');
});

test('ranks the places by the day of the map, with the number of the bubble', async ({ page }) => {
  await save(page, [LAKE, KEKES, PECS]);
  await page.goto(`/favorites?${MAP}`);
  await expect(rows(page)).toHaveCount(3, { timeout: 30_000 });
  await expect(page.locator('.mj-trip-marker')).toHaveCount(3);

  const day = panel(page).getByRole('button', { name: 'Thursday, December 10' });
  await day.click();
  await expect(day).toHaveAttribute('aria-pressed', 'true'); // innentől a sorok is a napéi
  const values = (await rows(page).locator('.current .value').allTextContents()).map(Number);
  expect(values).toEqual([...values].sort((a, b) => b - a));

  for (const name of ['Kékes', 'Near Pécs']) {
    const value = await row(page, name).locator('.current .value').textContent();
    await row(page, name).locator('.range').click();
    const bubble = page.locator('mj-point-summary');
    await expect(bubble.locator('h2')).toContainText(name);
    await expect(bubble.locator('.ring .value')).toHaveText(value!);
  }
  await expect(row(page, 'Kékes').locator('.meta')).toHaveText('at the summit');
});

test('a place can be taken off the list', async ({ page }) => {
  await save(page, [KEKES, PECS]);
  await page.goto(`/favorites?${MAP}`);
  await expect(rows(page)).toHaveCount(2, { timeout: 30_000 });
  await panel(page).getByRole('button', { name: 'Remove from favourites: Kékes' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('.mj-trip-marker')).toHaveCount(1);
  await expect(panel(page).getByRole('heading')).toBeFocused();
  await panel(page)
    .getByRole('button', { name: /^Remove/ })
    .click();
  await expect(panel(page).getByText(/no favourite places yet/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('mj-favorites'))).toBe('[]');
});

test('a place off the forecast area stays on the list without a number', async ({ page }) => {
  await save(page, [{ lat: 40.71, lon: -74, name: 'New York' }, PECS]);
  await page.goto(`/favorites?${MAP}`);
  await expect(rows(page)).toHaveCount(2, { timeout: 30_000 });
  await expect(rows(page).last()).toContainText('New York');
  await expect(rows(page).last().locator('.current .value')).toHaveText('–');
});

test('on a phone the list steps aside for the map', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 750 });
  await save(page, [KEKES, PECS]);
  await page.goto(`/favorites?${MAP}`);
  await row(page, 'Kékes').locator('.range').click({ timeout: 30_000 });
  await expect(panel(page)).toHaveAttribute('data-sheet', 'peek');
  await expect(page).toHaveURL(/[?&]p=47\.873,20\.008/);
  await expect(panel(page).locator('.summary')).toContainText('Wednesday, December 9');
});
