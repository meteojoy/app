import { type Page, expect, test } from '@playwright/test';
import { stubApi } from './api';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=5';

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await stubApi(page);
  await page.clock.setFixedTime('2026-12-09T10:00:00Z');
});

const panel = (page: Page) => page.locator('mj-extremes-page');
const country = (page: Page) => panel(page).getByRole('combobox', { name: 'Country' });

test('opens from the menu and compares countries by the same record', async ({ page }) => {
  await page.goto(`/?${MAP}`);
  await page.getByRole('button', { name: 'Menu', exact: true }).click({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Extremes by country' }).click();
  await country(page).selectOption('HU');
  await expect(page).toHaveURL(/\/extremes\?.*c=HU/);

  const coldest = panel(page).getByRole('button', { name: /^Coldest/ });
  await expect(coldest).toContainText('Gönc');
  await coldest.click();
  await expect(panel(page).locator('.podium li')).toHaveCount(3);
  await expect(page.locator('.mj-trip-marker')).toHaveCount(3);

  // a sor nyitva marad, a jelölők az új országéi
  await country(page).selectOption({ label: 'Austria' });
  await expect(coldest).toHaveAttribute('aria-expanded', 'true');
  await expect(coldest).toContainText('Nauders');
  await expect(page.getByRole('button', { name: /^1\. Nauders, .20\.4 °C$/ })).toBeVisible();

  await panel(page).getByRole('link', { name: 'Close the panel' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('.mj-trip-marker')).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]c=/);
  await expect(page).toHaveURL(/a=hiking/);
});

test('shows a place on the map on the day of its record', async ({ page }) => {
  await page.goto(`/extremes?${MAP}&c=SK`);
  await panel(page)
    .getByRole('button', { name: /^Warmest/ })
    .click({ timeout: 30_000 });
  await panel(page)
    .locator('.podium')
    .getByRole('button', { name: /Žihárec/ })
    .click();
  await expect(page).toHaveURL(/[?&]p=48\./);
  await expect(page).toHaveURL(/d=2026-12-10/);
});

test('says so when the run has no extremes', async ({ page }) => {
  await page.route('**/manifest.json', async (route) => {
    const manifest = (await (await route.fetch()).json()) as { extremes?: object[] };
    delete manifest.extremes;
    await route.fulfill({ json: manifest });
  });
  await page.goto(`/extremes?${MAP}`);
  await expect(panel(page).getByRole('status')).toHaveText(/no extremes/i, { timeout: 30_000 });
});

test.describe('in a Hungarian browser on a phone', () => {
  test.use({ locale: 'hu-HU', viewport: { width: 375, height: 750 } });

  test('starts with the country of the browser and keeps the map in sight', async ({ page }) => {
    await page.goto(`/extremes?${MAP}`);
    const list = page.getByRole('combobox', { name: 'Ország' });
    await expect(list).toHaveValue('HU', { timeout: 30_000 });
    await panel(page)
      .getByRole('button', { name: /^Leghidegebb/ })
      .click();
    await panel(page).locator('.podium').getByRole('button', { name: /Gönc/ }).click();
    await expect(panel(page)).toHaveAttribute('data-sheet', 'peek');
    await expect(panel(page).locator('.summary')).toContainText('Magyarország');
    await expect(panel(page).locator('.summary')).toBeInViewport();
  });
});
