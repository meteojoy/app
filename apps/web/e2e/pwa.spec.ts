import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { DIST, ORIGIN, expectColoredMap, serveProduction } from './production';

/** A telepített app az éles builden (ADR-0017). Előfeltétel: `pnpm build`. */

test.describe.configure({ timeout: 120_000 }); // az ngsw csak nyugalomban tölt le, lásd lent

/** Amit az oldal a böngészőben hagyott: service worker, gyorsítótár, helyi tárhely. */
const stored = (page: Page) =>
  page.evaluate(async () => ({
    workers: (await navigator.serviceWorker.getRegistrations()).length,
    caches: (await caches.keys()).length,
    values: localStorage.length,
  }));

/** Az app minden fájlja letöltve, és a service worker átvette az oldalt. */
async function expectReadyOffline(page: Page): Promise<void> {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
  await expect
    // az ngsw 5 s nyugalom után (legkésőbb 30 s múlva) tölti le a fájlokat, addig sorban áll
    .poll(() => page.evaluate(async () => (await fetch('/ngsw/state')).text()), { timeout: 45_000 })
    .toMatch(/Driver state: NORMAL(?![\s\S]*initialization\()[\s\S]*=== Version [0-9a-f]+/);
}

test('the manifest names icons that exist in the given size', () => {
  const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8')) as {
    icons: { src: string; sizes: string }[];
  };
  expect(manifest.icons).toHaveLength(3);
  for (const { src, sizes } of manifest.icons) {
    const png = readFileSync(join(DIST, src));
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes);
  }
});

test('stores nothing for a visitor, and gets ready for offline when installed', async ({
  context,
  page,
}) => {
  await serveProduction(context);
  await page.goto(`${ORIGIN}/?a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6`);
  await expectColoredMap(page);
  expect(await stored(page)).toEqual({ workers: 0, caches: 0, values: 0 });
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await expectReadyOffline(page);
});

test('the installed app opens without a connection, at the last view', async ({
  context,
  page,
}) => {
  let connected = true;
  await serveProduction(context, () => connected);
  // a Playwright nem tud telepített ablakot nyitni, csak a médiafeltételét adjuk meg
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => real(query.includes('display-mode') ? 'all' : query);
  });
  await page.goto(`${ORIGIN}/?a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6`);
  await expectReadyOffline(page);
  await page.reload(); // innentől a service worker is látja, mit néz a felhasználó
  await expectColoredMap(page);
  await expect(page).toHaveURL(/z=6\.0/);
  // ha a service worker menet közben veszi át az oldalt, a csempék már mentve vannak, a futás
  // mutatója még nem; a következő indulás ezért egyetlen új csempét sem tölt le
  await page.evaluate(async () =>
    (await caches.open('mj-data')).delete('https://data.meteojoy.com/free/latest.json'),
  );
  // sok megnézett csempe után is csak csempe törlődik: a stílus nélkül nem indulna el a térkép
  await page.evaluate(async () => {
    const cache = await caches.open('mj-basemap');
    for (let x = 0; x < 250; x++)
      await cache.put(`https://tiles.openfreemap.org/planet/1/9/${x}/1.pbf`, new Response(''));
  });
  await page.reload();
  await expectColoredMap(page);
  const saved = () =>
    page.evaluate(async () =>
      (await (await caches.open('mj-basemap')).keys()).map(({ url }) => url),
    );
  await expect
    .poll(async () => (await saved()).filter((url) => url.endsWith('.pbf')).length)
    .toBeLessThanOrEqual(220); // a 200 fölött csak a törlés óta megnézettek
  expect((await saved()).some((url) => url.includes('/styles/'))).toBe(true);

  // a legrosszabb eset: a hely alaptérkép-csempéi már kiestek; az előrejelzés akkor is látszik
  await page.evaluate(async () => {
    const cache = await caches.open('mj-basemap');
    for (const request of await cache.keys())
      if (request.url.includes('/planet/1/6/')) await cache.delete(request);
  });
  connected = false;
  await context.setOffline(true);
  await page.goto(`${ORIGIN}/`); // az ikon a kezdőlapot nyitja
  await expectColoredMap(page);
  await expect(page).toHaveURL(/lat=47\.150&lon=19\.500&z=6\.0/);
  await expect(page.getByText('You are offline.')).toBeVisible();
  // a még meg nem nyitott panelek kódja és szövege is megvan
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: 'Data sources and legal information' }).click();
  await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeVisible();
  // az alaptérkép csempéit a MapLibre külön workere kéri; azok is a gyorsítótárba kerülnek
  const basemap = await page.evaluate(async () =>
    (await (await caches.open('mj-basemap')).keys()).map(({ url }) => url),
  );
  expect(basemap.some((url) => url.endsWith('.pbf'))).toBe(true);

  connected = true;
  await context.setOffline(false);
  await expect(page.getByText('You are offline.')).toHaveCount(0);

  // gyenge térerő: az új futás mutatója megjön, a fájljai nem; a mentett futás megmarad
  await context.route('https://data.meteojoy.com/free/latest.json', (route) =>
    route.fulfill({
      json: {
        schema_version: 1,
        run_id: '2026120912',
        manifest: 'free/runs/2026120912/manifest.json',
      },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
  const missing = page.waitForResponse(/2026120912\/manifest\.json/);
  await page.goto(`${ORIGIN}/`);
  expect((await missing).status()).toBe(404);
  connected = false;
  await context.setOffline(true);
  await context.unroute('https://data.meteojoy.com/free/latest.json');
  await page.goto(`${ORIGIN}/`);
  await expectColoredMap(page);
});
