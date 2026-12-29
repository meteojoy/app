/**
 * A web Cloudflare Workere (Pages „advanced mode”: `_worker.js`); a `_routes.json` csak ezeket a
 * címeket adja neki, a fájlokat és az appot a Pages maga szolgálja ki.
 * - `/api/*`: továbbítás az API-nak. Így a munkamenet sütije a web saját címéé: a meteojoy.pages.dev
 *   és az api.meteojoy.com két külön webhely, ezért az API sütijét a böngészők harmadik félként
 *   tiltanák.
 * - `/hu/*`, `/en/*`, `/sitemap.xml`: a hegységek oldalai, a módszer és a tudásbázis (pages.ts),
 *   valamint a térkép megosztott linkje (share.ts).
 */
import type {
  Latest,
  MountainIndex,
  MountainMonths,
  PlaceNearestResponse,
} from '@meteojoy/contracts';
import {
  type Address,
  type Data,
  MAP_ID,
  METHOD_ID,
  feed,
  isLearn,
  learnPage,
  methodPage,
  page,
  parse,
  picture,
  sitemap,
  unavailable,
} from './pages';
import type { Lang } from './format';
import { isPublished } from './learn';
import { emptyPicture } from './picture';
import { isPreview, pointOf, sharedPage } from './share';
import { TEXT } from './text';

const API = 'https://api.meteojoy.com';
const DATA = 'https://data.meteojoy.com/free/';
/** Ennyi ideig (mp) marad egy oldal a böngészőben és a keresők tárában. */
const MAX_AGE = 600;

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** A `_headers` a Worker válaszaira nem érvényes; ezek ugyanazok, szűkebb CSP-vel (nincs szkript). */
const SECURITY = {
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; " +
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests",
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy':
    'camera=(), microphone=(), geolocation=(self), payment=(), usb=(), browsing-topics=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/'))
      // a Google-belépés átirányítását a böngészőnek kell követnie, nem a workernek
      return fetch(new Request(API + url.pathname + url.search, request), { redirect: 'manual' });

    if (url.pathname === '/sitemap.xml') {
      const data = await load().catch(failed);
      return data
        ? reply(sitemap(data, Date.now()), 'application/xml')
        : reply('', 'text/plain', 503);
    }

    const address = parse(url.pathname);
    if (!address || (isLearn(address.id) && !isPublished(Date.now())))
      return env.ASSETS.fetch(request); // a 404.html
    if (url.pathname !== address.canonical)
      return Response.redirect(new URL(address.canonical + url.search, url).href, 301);
    if (address.svg) return image(address, request, env);
    if (address.id === MAP_ID) {
      if (!isPreview(request)) return Response.redirect(new URL(`/${url.search}`, url).href, 302);
      const place = await nearest(url.searchParams, address.lang).catch(failed);
      return reply(sharedPage(address.lang, url.search, place), 'text/html');
    }
    if (address.id === METHOD_ID) return reply(methodPage(address.lang), 'text/html');
    if (isLearn(address.id)) return reply(learnPage(address), 'text/html');
    let body: string | null;
    try {
      body = (address.ics ? feed : page)(address, await load(), Date.now());
    } catch (error) {
      failed(error);
      // a naptárprogram ilyenkor a legutóbb letöltött napokat tartja meg
      return address.ics
        ? reply('', 'text/plain', 503)
        : reply(unavailable(address), 'text/html', 503);
    }
    if (body === null) return env.ASSETS.fetch(request);
    return reply(body, address.ics ? 'text/calendar' : 'text/html');
  },
};

/** A más honlapokra kitett kép; ott a hibát is képként kell látni. */
async function image(address: Address, request: Request, env: Env): Promise<Response> {
  let svg: string | null;
  try {
    svg = picture(address, await load(), Date.now());
  } catch (error) {
    failed(error);
    return reply(emptyPicture(TEXT[address.lang]), 'image/svg+xml', 503);
  }
  return svg === null ? env.ASSETS.fetch(request) : reply(svg, 'image/svg+xml');
}

/** JSON-fájl vagy API-válasz; `ttl` másodpercig a Cloudflare tárában marad. */
async function get<T>(url: string, ttl = 300): Promise<T> {
  const options: RequestInit & { cf: object } = {
    headers: { 'user-agent': 'MeteoJoy-pages/1.0' },
    signal: AbortSignal.timeout(8000),
    cf: { cacheEverything: true, cacheTtl: ttl },
  };
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json() as Promise<T>;
}

/** A megosztott pont neve; pont nélkül `null`. */
async function nearest(params: URLSearchParams, lang: Lang): Promise<PlaceNearestResponse | null> {
  const point = pointOf(params);
  if (!point) return null;
  return get(`${API}/api/places/nearest?${new URLSearchParams({ ...point, lang })}`, 86_400);
}

/** A legutóbbi futás hegységfájlja. */
async function load(): Promise<Data> {
  // hetente frissül, és nélküle is van oldal
  const months = get<MountainMonths>(`${DATA}history/mountains/hiking.json`).catch(failed);
  const { run_id, published_at } = await get<Latest>(`${DATA}latest.json`);
  // A futás fájljai egy évig a tárban maradnak; ha egy futást újra kiadunk, az új cím az újat hozza.
  const index = await get<MountainIndex>(
    `${DATA}runs/${run_id}/mountains/hiking.json?v=${published_at}`,
  );
  return { index, updated: published_at, months: await months };
}

/** A hiba a Cloudflare naplójába megy, a látogató 503-at kap. */
function failed(error: unknown): undefined {
  console.error('worker:', error);
}

function reply(body: string, type: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      ...SECURITY,
      // enélkül a böngésző más webhelyen nem mutatná meg a képet
      ...(type === 'image/svg+xml' && { 'cross-origin-resource-policy': 'cross-origin' }),
      'content-type': `${type}; charset=utf-8`,
      ...(status === 200
        ? { 'cache-control': `public, max-age=${MAX_AGE}` }
        : { 'cache-control': 'no-store', 'retry-after': '300' }),
    },
  });
}
