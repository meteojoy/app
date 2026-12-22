// Foglalási linkek: a jegyet és a szállást a partner oldalán foglalják (az app árat nem keres).
// ponytail: partnerazonosító nélkül; az affiliate-paraméterek a partnerprogramokkal jönnek

/** `YYYY-MM-DD` → `YYMMDD` (a Skyscanner útvonalában). */
const compact = (date: string) => date.slice(2).replaceAll('-', '');

/** Skyscanner napi nézet oda-vissza útra; a pontos járatokat és árakat ott látja. */
export function flightsUrl(from: string, to: string, depart: string, back: string): string {
  const path = [from, to, compact(depart), compact(back)].map((p) => p.toLowerCase()).join('/');
  return `https://www.skyscanner.net/transport/flights/${path}/?rtn=1`;
}

/** Booking.com szálláskeresés a célvárosra és a tartózkodás napjaira. */
export function staysUrl(city: string, checkin: string, checkout: string, lang: string): string {
  const query = new URLSearchParams({ ss: city, checkin, checkout, group_adults: '2', lang });
  return `https://www.booking.com/searchresults.html?${query}`;
}
