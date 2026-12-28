/**
 * A „Megosztás” gomb linkje (docs/adr/0019): `/hu/map?…`, a térkép paramétereivel. A böngésző innen
 * azonnal a térképre kerül; a linkelőnézetet készítő robot ezt a feliratot olvassa: hol és melyik
 * nap. Előrejelzett szám nincs benne: az előnézetet az oldalak eltárolják, a szám pedig elavulna,
 * és a kötelező „Nem hiteles adat” jelölés a levágott szövegből kimaradhatna.
 */
import type { PlaceNearestResponse } from '@meteojoy/contracts';
import { type Lang, escape, format, localDay } from './format';
import { CSS, ORIGIN } from './pages';
import { TEXT } from './text';

/** A pont a `p=lat,lon` paraméterből, az API-nak továbbadható alakban. */
export function pointOf(params: URLSearchParams): { lat: string; lon: string } | null {
  const match = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(params.get('p') ?? '');
  return match && { lat: match[1]!, lon: match[2]! };
}

/** A `d` paraméter (`2026-12-26` vagy `2026-12-26T12`, UTC) naptári napja; hibásnál `null`. */
function dayOf(params: URLSearchParams): string | null {
  const [, date, hour = 'T12'] = /^(\d{4}-\d\d-\d\d)(T\d\d)?$/.exec(params.get('d') ?? '') ?? [];
  const at = Date.parse(`${date}${hour}:00Z`);
  return Number.isNaN(at) ? null : localDay(at);
}

/**
 * Előnézetet készít-e a kérő, nem oldalt nyit. A mai böngészők elküldik a `Sec-Fetch-Dest` fejlécet,
 * a robotok nem; az iMessage WebKitje igen, de a Facebook robotjának mondja magát. Aki egyik szerint
 * sem ismerhető fel (régi böngésző), az a feliratot és a térkép linkjét látja.
 */
export const isPreview = ({ headers }: Request): boolean =>
  headers.get('sec-fetch-dest') !== 'document' ||
  /facebookexternalhit/i.test(headers.get('user-agent') ?? '');

/** A felirat; hely nélkül (nincs pont, vagy az API nem válaszol) általános cím. */
export function sharedPage(
  lang: Lang,
  search: string,
  found: PlaceNearestResponse | null | undefined,
): string {
  const t = TEXT[lang];
  const day = dayOf(new URLSearchParams(search));
  const name = found?.place && (found.within ? found.place.name : t.near(found.place.name));
  const date = day && format(day, lang, { weekday: 'long', month: 'long', day: 'numeric' });
  const title = escape([name || t.sharedTitle, date].filter(Boolean).join(' · '));
  // `og:url` nincs: a Facebook arra a címre vinne, és elveszne a hely és a nap
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | MeteoJoy</title>
<meta name="robots" content="noindex">
<meta name="description" content="${escape(t.sharedDescription)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MeteoJoy">
<meta property="og:locale" content="${t.locale}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${escape(t.sharedDescription)}">
<meta property="og:image" content="${ORIGIN}${t.shareImage}">
<meta property="og:image:width" content="1640">
<meta property="og:image:height" content="924">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>${CSS}</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p>${escape(t.sharedDescription)}</p>
<p class="links"><a href="/${escape(search)}">${t.map}</a></p>
</main>
</body>
</html>
`;
}
