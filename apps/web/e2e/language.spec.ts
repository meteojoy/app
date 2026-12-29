import { type Page, expect, test } from '@playwright/test';
import { stubApi } from './api';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6';

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await stubApi(page);
});

const layers = (page: Page, title: string) => page.locator('summary', { hasText: title });
const hungarian = (page: Page) => page.getByRole('button', { name: 'HU: váltás magyarra' });

test('switches to Hungarian and back, and keeps the choice in the URL only', async ({ page }) => {
  await page.goto(`/?${MAP}`);
  await expect(page).toHaveURL(/z=6\.0/, { timeout: 30_000 }); // a térkép kész
  await hungarian(page).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hu');
  await expect(layers(page, 'Rétegek')).toBeVisible();
  await expect(page).toHaveURL(/lang=hu/);
  // az adatkezelési tájékoztató szerint belépés nélkül semmit nem teszünk a böngészőbe
  expect(await page.evaluate(() => localStorage.length + document.cookie.length)).toBe(0);

  await page.reload();
  await expect(layers(page, 'Rétegek')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'EN: switch to English' }).click();
  await expect(layers(page, 'Layers')).toBeVisible();
  await expect(page).not.toHaveURL(/lang=/); // a böngésző nyelve nem kell a linkbe
});

test('the open details follow the language, with the texts of the charts', async ({ page }) => {
  await page.goto(`/?${MAP}&p=47.873,20.008&m=sci`);
  const details = page.locator('mj-point-panel');
  // a grafikon csak a látható részen töltődik be
  await details.getByText('Loading the chart…').scrollIntoViewIfNeeded({ timeout: 30_000 });
  await expect(details.locator('mj-meteogram canvas').first()).toBeVisible();
  await hungarian(page).click();
  await expect(layers(page, 'Rétegek')).toBeVisible();
  // minden szöveg és felirat a fordításból jön: se kulcs, se angol maradék
  const texts = await details.evaluate((panel: HTMLElement) =>
    [...panel.querySelectorAll('[aria-label]')]
      .map((e) => e.getAttribute('aria-label') ?? '')
      .concat(panel.innerText)
      .join('\n'),
  );
  expect(texts).toContain('Hőmérséklet -'); // a grafikon összefoglalója
  expect(texts).not.toMatch(/map\.[a-z]+\.|Temperature|Wind|Rain|Cloud|Monday|Wednesday/);
});

test('the header fits the narrowest phone, with every button in reach', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/account/methods', (route) =>
    route.fulfill({ json: { methods: ['email'] } }),
  );
  await page.goto(`/?${MAP}`);
  const buttons = page.locator('header .tool');
  await expect(buttons).toHaveCount(3, { timeout: 30_000 });
  for (const button of await buttons.all()) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
});
