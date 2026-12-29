import { type Page, expect, test } from '@playwright/test';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6';

async function mock(page: Page): Promise<void> {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await page.route('**/api/**', (route) => route.fulfill({ json: { methods: [] } }));
}

const openMenu = (page: Page) =>
  page.getByRole('button', { name: 'Menu', exact: true }).click({ timeout: 30_000 });

test('opens the terms of use in English from the header and closes them', async ({ page }) => {
  await mock(page);
  await page.goto(`/?${MAP}`);
  await openMenu(page);
  await page.getByRole('button', { name: 'Data sources and legal information' }).click();
  await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeFocused();
  await expect(page.getByText('not a weather warning')).toBeVisible();
  await expect(page.locator('mj-legal-page h3')).toHaveCount(6);
  await page.getByRole('link', { name: 'Close', exact: true }).click();
  await expect(page.locator('mj-legal-page')).toHaveCount(0);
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
  const panel = page.locator('mj-legal-page');
  await expect(panel.getByRole('link', { name: 'ECMWF open data' })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'CC-BY-4.0' }).first()).toBeVisible();
  await expect(panel.getByText('based on data and products of the European')).toBeVisible();
});

// a panel még töltődik, amikor a térkép az új napot az URL-be írja: a kattintás nem veszhet el
test('opens the panel even if the map updates the URL at the same moment', async ({ page }) => {
  await mock(page);
  await page.goto(`/?${MAP}`);
  await openMenu(page);
  const open = page.getByRole('button', { name: 'Data sources and legal information' });
  const nextDay = page.getByRole('button', { name: /^Thursday, December 10/ });
  await expect(nextDay).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/z=6\.0/); // a térkép kész, az első URL-írás megtörtént
  const day = await nextDay.elementHandle();
  await open.evaluate((button: HTMLElement, day) => {
    button.click();
    (day as HTMLElement).click();
  }, day);
  await expect(page.locator('mj-legal-page h3').first()).toBeVisible();
  await expect(page).toHaveURL(/\/terms\?.*d=2026-12-10/);
});

test('a panel opened before the map has loaded keeps the shared view', async ({ page }) => {
  await mock(page);
  // a térkép kódja külön darabban jön; lassítva a fejléc gombja biztosan előbb használható
  await page.route(/chunk-[^/]*\.js/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await page.goto(`/?${MAP}`);
  await openMenu(page);
  await page.getByRole('button', { name: 'Data sources and legal information' }).click();
  await expect(page.locator('mj-legal-page h3').first()).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/lat=47\.150&lon=19\.500&z=6\.0/);
});

test('leads from the terms to the privacy notice and back', async ({ page }) => {
  await mock(page);
  await page.goto('/terms');
  const panel = page.locator('mj-legal-page');
  await panel.getByRole('link', { name: 'Privacy notice' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Privacy notice' })).toBeFocused();
  await expect(panel.getByText('We do not put cookies in your browser')).toBeVisible();
  await expect(panel.locator('h3')).toHaveCount(9);
  await expect(panel.locator('details')).toHaveCount(0);
  await panel.getByRole('link', { name: 'Terms of use' }).click();
  await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeFocused();
});

test.describe('in a Hungarian browser on a phone', () => {
  test.use({ locale: 'hu-HU', viewport: { width: 375, height: 750 } });

  test('shows the terms in Hungarian on a direct visit', async ({ page }) => {
    await mock(page);
    await page.goto('/terms');
    await expect(page.getByRole('heading', { name: 'Felhasználási feltételek' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText('nem hiteles adat, és nem veszélyjelzés')).toBeVisible();
    await page.getByText('a magyar az irányadó').scrollIntoViewIfNeeded();
    await expect(page.getByText('a magyar az irányadó')).toBeInViewport();
  });

  test('shows the privacy notice in Hungarian on a direct visit', async ({ page }) => {
    await mock(page);
    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: 'Adatkezelési tájékoztató' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText('Nem teszünk sütit a böngésződbe')).toBeVisible();
    // a hosszú webcím is törik: a panel nem görgethető oldalra
    const body = page.locator('mj-legal-page .body');
    await expect(body).toContainText('information_about_page_insights_data');
    expect(await body.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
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
    await expect(page.locator('.attribution')).toContainText('Nem hiteles adat');
    const line = await page.locator('.attribution').boundingBox();
    const dock = await page.locator('.dock .bottom').boundingBox();
    expect(line!.y).toBeGreaterThanOrEqual(dock!.y + dock!.height);
  });
});
