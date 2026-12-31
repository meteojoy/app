/**
 * A telepített app service workere (ADR-0017). Az app fájljait az Angular ngsw-workere tölti le és
 * frissíti; ez a fájl a megnézett előrejelzést és alaptérképet teszi el, hogy kapcsolat nélkül is
 * megnyíljon. Azért saját kód, mert a PMTiles részletkéréseit (Range, 206) az ngsw nem tárolja.
 */
const CACHES = {
  'https://data.meteojoy.com/free/': 'mj-data',
  'https://tiles.openfreemap.org/': 'mj-basemap',
};
/** Ezeken a címeken örökre ugyanaz a tartalom van; a többi (pl. `latest.json`) változik. */
const IMMUTABLE = /\/free\/runs\/|\.pbf$|\/sprites\//;
/**
 * Az új futás mutatója csak akkor lép a régi helyére, ha a futásból már egy csempe is megjött.
 * Különben gyenge térerőn a kis mutató kicserélődne, és kapcsolat nélkül nem lenne mit mutatni.
 */
const LATEST = 'https://data.meteojoy.com/free/latest.json';
const PENDING = `${LATEST}?pending`;
/** Futás csempéje: egy PMTiles-fájl részlete, de nem az elejéről (ott a fejléc van). */
const TILE = /\/free\/runs\/([^/]+)\/.*\.pmtiles\?bytes=[1-9]/;
/** Gyenge térerőn ennyit várunk a friss válaszra, utána a mentett jön. */
const PATIENCE_MS = 4000;
const BASEMAP_TILES = 200; // kb. 20–40 MB
/** Az alaptérkép csempéje; a stílus, a betűk és az ikonok nem azok, nélkülük nincs térkép. */
const BASEMAP_TILE = /\/\d+\/\d+\/\d+\.\w+$/;

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const base = Object.keys(CACHES).find((prefix) => request.url.startsWith(prefix));
  if (!base || request.method !== 'GET') return;
  event.stopImmediatePropagation(); // az ngsw ne válaszoljon rá még egyszer
  event.respondWith(answer(event, CACHES[base]));
});

async function answer(event, cacheName) {
  const { request } = event;
  const range = request.headers.get('range');
  const key = range ? `${request.url}?${range}` : request.url;
  const cache = await caches.open(cacheName);
  const saved = await cache.match(key, { ignoreVary: true });
  if (saved && IMMUTABLE.test(request.url)) {
    event.waitUntil(switchTo(key, cache)); // a futás minden csempéje lehet már mentve
    return restore(saved);
  }

  const fresh = fetch(request);
  // a megtelt tárhely ne vigye el a választ; a mentés a válasz után is befejeződhet
  event.waitUntil(
    fresh
      .then(async (response) => {
        // részletkérésre a kiszolgáló néha a teljes, több száz MB-os fájlt küldi: azt nem mentjük
        if (!response.ok || (range && response.status !== 206)) return;
        await save(cache, key, response.clone());
        await switchTo(key, cache);
      })
      .catch(() => {}),
  );
  if (!saved) return fresh;
  const inTime = await Promise.race([
    fresh.then((response) => (response.ok ? response : undefined)).catch(() => undefined),
    new Promise((done) => setTimeout(done, PATIENCE_MS)),
  ]);
  return inTime ?? restore(saved);
}

/** A Cache API a 206-os választ visszautasítja, ezért 200-asként kerül be. */
async function save(cache, key, response) {
  if (response.status === 206) {
    const { headers } = response;
    await cache.put(key, new Response(await response.blob(), { headers }));
  } else {
    await cache.put(key === LATEST ? PENDING : key, response);
  }
}

function restore(saved) {
  const partial = saved.headers.has('content-range');
  return partial ? new Response(saved.body, { status: 206, headers: saved.headers }) : saved;
}

/**
 * Ha egy új futás csempéje megvan, a futás a régi helyére lép; az alaptérképből a legutóbb letöltött
 * csempék maradnak.
 */
async function switchTo(key, data) {
  const run = TILE.exec(key)?.[1];
  const pending = run && (await data.match(PENDING, { ignoreVary: true }));
  if (!pending || (await pending.clone().json()).run_id !== run) return;
  await data.put(LATEST, pending);
  await data.delete(PENDING, { ignoreVary: true });
  for (const { url } of await data.keys()) {
    if (url.includes('/free/runs/') && !url.includes(`/free/runs/${run}/`)) await data.delete(url);
  }
  const basemap = await caches.open(CACHES['https://tiles.openfreemap.org/']);
  const tiles = (await basemap.keys()).filter(({ url }) => BASEMAP_TILE.test(url));
  for (const request of tiles.slice(0, -BASEMAP_TILES)) await basemap.delete(request);
}

importScripts('./ngsw-worker.js');
