import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { stubApi } from './api';

const URL = '/?a=hiking&d=2026-12-09&lat=47.5&lon=19.5&z=7&p=47.5,19.3';
const NAME = 'meteojoy-2026-12-09.png';

type Shared = { name: string; type: string; url: string } | undefined;

/** A rendszer megosztója helyett: megjegyzi, mit kapott. `false`: a böngésző nem tud képet megosztani. */
async function open(page: Page, canShare: boolean): Promise<void> {
  await stubApi(page);
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await page.addInitScript((able) => {
    Object.assign(navigator, {
      canShare: () => able,
      share: async ({ files, url }: { files: File[]; url: string }) => {
        const [{ name, type }] = files as [File];
        Object.assign(window, { shared: { name, type, url } });
      },
    });
  }, canShare);
  await page.goto(URL);
  await page
    .locator('mj-point-summary')
    .getByRole('button', { name: 'Share' })
    .click({ timeout: 30_000 });
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
}

test('shares the card of a point as an image with the link of the view', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, true);
  const dialog = page.getByRole('dialog', { name: 'Weather card' });
  await expect(dialog.getByRole('img')).toHaveAccessibleName(
    /^Selected point, Wednesday, December 9\. Hiking: \d+ \(.+\)$/,
  );

  await dialog.getByRole('button', { name: 'Share' }).click();
  const shared = () => page.evaluate(() => (window as { shared?: Shared }).shared);
  await expect.poll(shared).toMatchObject({ name: NAME, type: 'image/png' });
  const link = (await shared())!.url;
  expect(link).toContain('/en/map?'); // ezt a címet a Worker látja el felirattal (worker/share.ts)
  expect(link).toContain('p=47.5,19.3');
  expect(link).toContain('d=2026-12-09');

  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByRole('status')).toHaveText('The link is on your clipboard.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  const { violations } = await new AxeBuilder({ page })
    .include('dialog')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations).toEqual([]);

  // az Escape csak a kártyát zárja be, a pont buboréka marad
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('mj-point-summary')).toBeVisible();
});

test('offers a download where the browser cannot share images', async ({ page }) => {
  await open(page, false);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Share' })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Download image' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(NAME);
  const png = await readFile(await file.path());
  // PNG-fejléc: szélesség és magasság
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
});
