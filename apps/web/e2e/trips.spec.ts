import { expect, test } from '@playwright/test';
import { stubApi } from './api';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=5';

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await stubApi(page);
  // a minta napjai előtti nap: a tervező csak a holnaputól kezdődő indulásokat mutatja
  await page.clock.setFixedTime('2026-12-08T10:00:00Z');
});

test('ranks the destinations from the URL and keeps the form in the URL', async ({ page }) => {
  await page.goto(`/trips?${MAP}&from=VIE&n=2`);
  const panel = page.locator('mj-trips-page');
  await expect(panel.getByRole('combobox', { name: 'From' })).toHaveValue('VIE', {
    timeout: 30_000,
  });
  await expect(panel.getByRole('slider', { name: 'Nights' })).toHaveValue('2');
  await expect(panel.locator('mj-trip-card')).toHaveCount(10);
  await expect(page.locator('.mj-trip-marker')).toHaveCount(10);
  // a minta ENS-e az első három napot fedi: a kártya kiírja a tartózkodás megbízhatóságát
  await expect(
    panel.locator('mj-trip-card .note', { hasText: /^Predictability: \d+%$/ }).first(),
  ).toBeVisible();

  await panel.getByRole('combobox', { name: 'From' }).selectOption('BUD');
  await panel.getByRole('slider', { name: 'Nights' }).fill('4');
  await expect(page).toHaveURL(/from=BUD/);
  await expect(page).toHaveURL(/n=4/);
  await expect(panel.locator('mj-trip-card .band li').first()).toBeVisible();
  await expect(panel.locator('mj-trip-card').first().locator('.band li')).toHaveCount(5);
});

test('shows a destination on the map', async ({ page }) => {
  await page.goto(`/trips?${MAP}&from=BUD&n=3`);
  const card = page.locator('mj-trip-card').first();
  await card.getByRole('button', { name: 'Show on map' }).click({ timeout: 30_000 });
  await expect(page).toHaveURL(/[?&]p=/);
  await expect(card.getByRole('link', { name: 'Flights' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.skyscanner\.net\/transport\/flights\/bud\//,
  );
});

test('the menu opens and closes the panel, the map state stays', async ({ page }) => {
  await page.goto(`/?${MAP}`);
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const toggle = page.getByRole('button', { name: 'Where to go?' });
  await menu.click({ timeout: 30_000 });
  await toggle.click();
  await expect(page).toHaveURL(/\/nearby\?/);
  await expect(toggle).toBeHidden(); // a választás után a menü bezárul
  await page.getByRole('link', { name: 'By plane' }).click();
  await expect(page).toHaveURL(/\/trips\?/);
  await menu.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/from=[A-Z]{3}/);

  await toggle.click();
  await expect(page.locator('mj-trips-page')).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&](from|n)=/);
  await expect(page).toHaveURL(/a=hiking/);
});

test('lists only destinations for the activity and filters by a second one', async ({ page }) => {
  await page.goto(`/trips?${MAP}&from=BUD&n=3`);
  const panel = page.locator('mj-trips-page');
  const cards = panel.locator('mj-trip-card');
  // túrázás: minden célpont túracímkés
  await expect(cards).toHaveCount(10, { timeout: 30_000 });
  for (const card of await cards.all())
    await expect(card.locator('h3 small')).toContainText('Hiking');

  const filters = panel.getByRole('group', { name: 'Filter by activity' });
  await expect(filters.getByRole('button', { name: 'Hiking' })).toHaveCount(0);
  await filters.getByRole('button', { name: 'Beach' }).click();
  await expect(page).toHaveURL(/[?&]t=beach/);
  for (const card of await cards.all()) {
    await expect(card.locator('h3 small')).toContainText('Hiking');
    await expect(card.locator('h3 small')).toContainText('Beach');
  }
  await filters.getByRole('button', { name: 'Beach' }).click();
  await expect(page).not.toHaveURL(/[?&]t=/);
});
