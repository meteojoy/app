import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { type BrowserContext, type Page, type Route, expect } from '@playwright/test';
import { decodePng } from './reference';

/**
 * Az éles build a Cloudflare Pages fejléceivel (`public/_headers`), szerver nélkül: a Playwright
 * route-jai szolgálják ki a `dist`-et, a `data.meteojoy.com` helyett a `sample-run`-t. A CSP-t a
 * böngésző érvényesíti, így ha egy forrás hiányzik belőle, a térkép nem rajzolódik ki.
 * Előfeltétel: `pnpm build`.
 */
export const ORIGIN = 'https://meteojoy.test';
export const DIST = join(__dirname, '../dist/web/browser');
export const SAMPLE = join(__dirname, '../sample-run');
const R2_CORS = {
  'access-control-allow-origin': '*',
  'access-control-expose-headers': 'ETag,Content-Length,Content-Range',
};

/** A `_headers` fájl `/*` blokkja; a fájl más útvonalra nem ad szabályt. */
export function pagesHeaders(): Record<string, string> {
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

/** Az app útvonalai a `_redirects` fájlból: ezekre a Pages a kezdőlapot adja, 200-zal. */
export function rewrites(): string[] {
  return readFileSync(join(DIST, '_redirects'), 'utf8')
    .split('\n')
    .flatMap((line) => /^(\/\S+) \/ 200\s*$/.exec(line)?.[1] ?? []);
}

/** Pages: létező fájl, az app útvonalaira az index.html, minden másra a 404.html. */
export function servePages(route: Route, headers: Record<string, string>) {
  const { pathname } = new URL(route.request().url());
  const file = join(DIST, decodeURIComponent(pathname));
  if (isFile(file)) return route.fulfill({ path: file, headers });
  const known = pathname === '/' || rewrites().includes(pathname);
  return route.fulfill({
    path: join(DIST, known ? 'index.html' : '404.html'),
    status: known ? 200 : 404,
    headers,
  });
}

/** R2: CORS és Range, ahogy a bucketben be van állítva; `fileOf`: a kért cím mintafájlja. */
export function serveR2(route: Route, fileOf = (url: URL) => url.pathname) {
  const request = route.request();
  if (request.method() === 'OPTIONS') {
    return route.fulfill({
      status: 204,
      headers: { ...R2_CORS, 'access-control-allow-headers': 'range,if-match' },
    });
  }
  const file = join(SAMPLE, fileOf(new URL(request.url())));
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

const BASEMAP = 'https://tiles.openfreemap.org';
/** Fehér alaptérkép, egy üres vektoros forrással (a csempéit a MapLibre workere kéri le). */
const STYLE = {
  version: 8,
  sources: {
    openmaptiles: { type: 'vector', tiles: [`${BASEMAP}/planet/1/{z}/{x}/{y}.pbf`], maxzoom: 14 },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
    { id: 'roads', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
  ],
};

/**
 * Az egész éles környezet a `context` route-jaival; a service worker kéréseit csak ezek látják, az
 * oldaléi nem. `connected`: hamis válasznál minden kérés elbukik, mint térerő nélkül.
 */
export async function serveProduction(
  context: BrowserContext,
  connected: () => boolean = () => true,
): Promise<void> {
  const headers = pagesHeaders();
  const open = { 'access-control-allow-origin': '*' };
  const serve = (url: string, answer: (route: Route) => Promise<void>) =>
    context.route(url, (route) =>
      connected() ? answer(route) : route.abort('internetdisconnected'),
    );
  await serve(`${ORIGIN}/**`, (route) => servePages(route, headers));
  await serve('https://data.meteojoy.com/**', (route) => serveR2(route));
  await serve('https://api.meteojoy.com/**', (route) =>
    route.fulfill({ json: { methods: ['email'] }, headers: open }),
  );
  await serve(`${BASEMAP}/**`, (route) =>
    route.request().url().endsWith('.pbf')
      ? route.fulfill({ body: '', headers: open })
      : route.fulfill({ json: STYLE, headers: open }),
  );
}

/**
 * Vár, amíg a térkép közepe (Magyarország) az index színe, nem a fehér háttér; a WebGL CPU-n fut,
 * terhelt gépen az első kép 5 s-nál tovább is tarthat.
 */
export async function expectColoredMap(page: Page): Promise<void> {
  const map = page.locator('.map');
  await expect(map.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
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
}
