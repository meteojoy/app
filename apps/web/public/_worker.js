// Cloudflare Pages: az `/api/*` kéréseket az API-nak továbbítja (`_routes.json`), a fájlokat a Pages
// maga szolgálja ki. Így a munkamenet sütije a web saját címéé: a meteojoy.pages.dev és az
// api.meteojoy.com két külön webhely, ezért az API sütijét a böngészők harmadik félként tiltanák.
const API = 'https://api.meteojoy.com';

export default {
  fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    // ide a `_routes.json` miatt nem jut fájlkérés; ha mégis, az oldal akkor is működjön
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    // a Google-belépés átirányítását a böngészőnek kell követnie, nem a workernek
    return fetch(new Request(API + pathname + search, request), { redirect: 'manual' });
  },
};
