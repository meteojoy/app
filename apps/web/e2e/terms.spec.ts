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
  await page.getByRole('button', { name: 'Terms of use' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeFocused();
  await expect(page.getByText('not a weather warning')).toBeVisible();
  await expect(page.locator('mj-terms-page h3')).toHaveCount(6);
  await page.getByRole('link', { name: 'Close the terms' }).click();
  await expect(page.locator('mj-terms-page')).toHaveCount(0);
  expect(page.url()).toContain('a=hiking');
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
});
