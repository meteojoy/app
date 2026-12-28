import type { HttpResourceRequest } from '@angular/common/http';
import { InjectionToken, isDevMode } from '@angular/core';
import type { Place, PlaceSearchResponse } from '@meteojoy/contracts';

/**
 * Az API gyökere. Fejlesztéskor a dev-server a helyi API-ra továbbít (`proxy.conf.json`),
 * élesben az `api.meteojoy.com`; új forrásnál a CSP `connect-src` is változik.
 */
export const API_URL = new InjectionToken<string>('API_URL', {
  factory: () => (isDevMode() ? '/api/' : 'https://api.meteojoy.com/api/'),
});

export interface SearchQuery {
  text: string;
  /** A térkép közepe: a közeli találatok előrébb kerülnek. */
  near: { lat: number; lon: number };
  lang: string;
}

/** Helykeresés a saját adatbázisból (`GET /api/places/search`, ADR-0011). */
export function placeSearchRequest(apiUrl: string, query: SearchQuery): HttpResourceRequest {
  return {
    url: `${apiUrl}places/search`,
    params: {
      q: query.text,
      // egy tizedes (~10 km) elég a súlyozáshoz, és a válasz így gyorsítótárazható
      lat: query.near.lat.toFixed(1),
      lon: query.near.lon.toFixed(1),
      lang: query.lang === 'hu' ? 'hu' : 'en',
    },
  };
}

/**
 * A pont neve (`GET /api/places/nearest`): csúcs vagy település. Három tizedessel, mint a térképen
 * választott pont: két tizedes (~1 km) mellett a csúcs nem volna felismerhető. A saját helyzetet a
 * `locate-button` már előtte ~1 km-re kerekíti.
 */
export function nearestPlaceRequest(
  apiUrl: string,
  point: { lat: number; lon: number },
  lang: string,
): HttpResourceRequest {
  return {
    url: `${apiUrl}places/nearest`,
    params: {
      lat: point.lat.toFixed(3),
      lon: point.lon.toFixed(3),
      lang: lang === 'hu' ? 'hu' : 'en',
    },
  };
}

/** A válasz a szerződés szerinti; a Zod-validálás a böngészőben csak a csomagot növelné. */
export function parsePlaces(body: unknown): Place[] {
  return (body as PlaceSearchResponse | null)?.places ?? [];
}

/** Pont az URL-ből: `lat,lon`. */
export function parsePoint(value: string | undefined): { lat: number; lon: number } | null {
  const [lat, lon] = (value ?? '').split(',').map(Number);
  return value && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat!) <= 90
    ? { lat: lat!, lon: lon! }
    : null;
}
