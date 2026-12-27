import { type Page, expect, test } from '@playwright/test';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6';

async function mock(page: Page): Promise<void> {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await page.route('**/api/**', (route) => route.fulfill({ json: { methods: [] } }));
}

test('opens the terms of use in English from the header and closes them', async ({ page }) => {
  await mock(page);
  await page.goto(`/?${MAP}`);
  await page.getByRole('button', { name: 'Data sources and terms' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeFocused();
  await expect(page.getByText('not a weather warning')).toBeVisible();
  await expect(page.locator('mj-terms-page h3')).toHaveCount(6);
  await page.getByRole('link', { name: 'Close the terms' }).click();
  await expect(page.locator('mj-terms-page')).toHaveCount(0);
  expect(page.url()).toContain('a=hiking');
});

test('the source line on the map opens the full list of sources', async ({ page }) => {
  await mock(page);
  await page.goto(`/?${MAP}`);
  const line = page.locator('.attribution');
  await expect(line).toContainText('ECMWF', { timeout: 30_000 });
  await expect(line).toContainText('© OpenMapTiles');
  await expect(line).toContainText('© OpenStreetMap');
  await line.getByRole('link', { name: 'Data: ECMWF' }).click();
  const panel = page.locator('mj-terms-page');
  await expect(panel.getByRole('link', { name: 'ECMWF open data' })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'CC-BY-4.0' }).first()).toBeVisible();
  await expect(panel.getByText('based on data and products of the European')).toBeVisible();
});

test.describe('in a Hungarian browser on a phone', () => {
  test.use({ locale: 'hu-HU', viewport: { width: 375, height: 750 } });

  test('shows the terms in Hungarian on a direct visit', async ({ page }) => {
    await mock(page);
    await page.goto('/terms');
    await expect(page.getByRole('heading', { name: 'Felhasználási feltételek' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText('nem veszélyjelzés')).toBeVisible();
    await page.getByText('a magyar az irányadó').scrollIntoViewIfNeeded();
    await expect(page.getByText('a magyar az irányadó')).toBeInViewport();
  });

  test('the source line stays below the timeline', async ({ page }) => {
    await mock(page);
    // élesben több modell van, mint a mintában: a sor a leghosszabb alakjában is férjen el
    await page.route('**/manifest.json', async (route) => {
      const manifest = (await (await route.fetch()).json()) as { attribution: object[] };
      for (const name of ['Deutscher Wetterdienst (DWD) open data', 'Source: MeteoSwiss'])
        manifest.attribution.push({
          name,
          license: 'CC-BY-4.0',
          url: `https://${name.length}.test`,
        });
      await route.fulfill({ json: manifest });
    });
    await page.goto(`/?${MAP}`);
    await expect(page.locator('.attribution')).toContainText('MeteoSwiss', { timeout: 30_000 });
    const line = await page.locator('.attribution').boundingBox();
    const dock = await page.locator('.dock .bottom').boundingBox();
    expect(line!.y).toBeGreaterThanOrEqual(dock!.y + dock!.height);
  });
});
