import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { type Route, expect, test } from '@playwright/test';
import { decodePng } from './reference';

/**
 * Az éles build a Cloudflare Pages fejléceivel (`public/_headers`), szerver nélkül: a Playwright
 * route-jai szolgálják ki a `dist`-et, a `data.meteojoy.com` helyett a `sample-run`-t. A CSP-t a
 * böngésző érvényesíti, így ha egy forrás hiányzik belőle, a térkép nem rajzolódik ki.
 * Előfeltétel: `pnpm build`.
 */
const ORIGIN = 'https://meteojoy.test';
const DIST = join(__dirname, '../dist/web/browser');
const SAMPLE = join(__dirname, '../sample-run');
const R2_CORS = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'ETag,Content-Length,Content-Range',
};

/** A `_headers` fájl `/*` blokkja; a fájl más útvonalra nem ad szabályt. */
function pagesHeaders(): Record<string, string> {
  return Object.fromEntries(
    readFileSync(join(DIST, '_headers'), 'utf8')
      .split('\n')
      .filter((line) => /^\s+[\w-]+:/.test(line))
      .map((line) => {
        const at = line.indexOf(':');
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
      }),
  );
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

/** Pages: létező fájl, különben az index.html (SPA). */
function servePages(route: Route, headers: Record<string, string>) {
  const file = join(DIST, decodeURIComponent(new URL(route.request().url()).pathname));
  return route.fulfill({ path: isFile(file) ? file : join(DIST, 'index.html'), headers });
}

/** R2: CORS és Range, ahogy a bucketben be van állítva. */
function serveR2(route: Route) {
  const request = route.request();
  if (request.method() === 'OPTIONS') {
    return route.fulfill({
      status: 204,
      headers: { ...R2_CORS, 'access-control-allow-headers': 'range,if-match' },
    });
  }
  const file = join(SAMPLE, new URL(request.url()).pathname);
  if (!isFile(file)) return route.fulfill({ status: 404, headers: R2_CORS });
  const body = readFileSync(file);
  const type = extname(file) === '.json' ? 'application/json' : 'application/octet-stream';
  const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers()['range'] ?? '');
  if (!range) return route.fulfill({ body, contentType: type, headers: R2_CORS });
  const start = Number(range[1]);
  const end = Math.min(Number(range[2]), body.length - 1);
  return route.fulfill({
    status: 206,
    body: body.subarray(start, end + 1),
    contentType: type,
    headers: { ...R2_CORS, 'content-range': `bytes ${start}-${end}/${body.length}` },
  });
}

test('the production build renders the map under the Pages security headers', async ({ page }) => {
  const headers = pagesHeaders();
  expect(headers['Content-Security-Policy']).toContain("script-src 'self'");

  await page.route(`${ORIGIN}/**`, (route) => servePages(route, headers));
  await page.route('https://data.meteojoy.com/**', serveR2);
  await page.route('https://api.meteojoy.com/**', (route) =>
    route.fulfill({
      json: { methods: ['email'] },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {},
        layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#fff' } }],
      },
    }),
  );

  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`),
    ),
  );

  await page.goto(`${ORIGIN}/?a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6`);
  const map = page.locator('.map');
  await expect(map.locator('canvas').first()).toBeVisible({ timeout: 30_000 });

  // a térkép közepe (Magyarország) az index színe, nem a fehér háttér; a WebGL CPU-n fut, terhelt
  // gépen az első kép 5 s-nál tovább is tarthat
  await expect
    .poll(
      async () => {
        const image = decodePng(await map.screenshot());
        const at = image.channels * ((image.height >> 1) * image.width + (image.width >> 1));
        // a legkisebb csatorna: a skála közepe (#fee08b) vörösben szinte fehér, kékben nem
        return Math.min(...image.data.subarray(at, at + 3));
      },
      { timeout: 30_000 },
    )
    .toBeLessThan(250);
  // a fiókgomb az API válaszából jelenik meg: a CSP az API-t is átengedi
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
  expect(errors).toEqual([]);
});
