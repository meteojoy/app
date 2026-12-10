import type { HttpResourceRequest } from '@angular/common/http';
import type { Place } from '@meteojoy/contracts';

// A helykereső forrása (ADR-0005): most a Photon nyilvános keresője, később a saját API
// (`GET /api/places/search`). Csere esetén csak ez a fájl és a CSP `connect-src` változik.
export const PHOTON_URL = 'https://photon.komoot.io/api/';

/** Házak és utcák nélkül: települések, tájak, csúcsok, közigazgatási egységek. */
const LAYERS = ['city', 'district', 'locality', 'county', 'state', 'country', 'other'];
/** A Photon nyelvei; a többi nyelven a helyi név (`default`) jön. */
const LANGUAGES = new Set(['en', 'de', 'fr']);

export interface SearchQuery {
  text: string;
  /** A térkép közepe: a közeli találatok előrébb kerülnek. */
  near: { lat: number; lon: number };
  /** A térkép kerete: [nyugat, dél, kelet, észak]. */
  bounds: readonly [number, number, number, number];
  lang: string;
}

export function placeSearchRequest(query: SearchQuery): HttpResourceRequest {
  return {
    url: PHOTON_URL,
    params: {
      q: query.text,
      limit: 8,
      lat: query.near.lat.toFixed(2),
      lon: query.near.lon.toFixed(2),
      bbox: query.bounds.join(','),
      lang: LANGUAGES.has(query.lang) ? query.lang : 'default',
      layer: LAYERS,
    },
  };
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_type?: string;
    osm_id?: number;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

/** A Photon GeoJSON-válasza találatokká; név nélküli elem nem kerül a listába. */
export function parsePlaces(body: unknown): Place[] {
  const features = (body as { features?: PhotonFeature[] } | null)?.features ?? [];
  return features.flatMap(({ geometry, properties: p }) => {
    if (!p.name) return [];
    const [lon, lat] = geometry.coordinates;
    const parts = [p.city, p.county ?? p.state, p.country].filter(
      (part): part is string => !!part && part !== p.name,
    );
    return [
      {
        id: `${p.osm_type ?? ''}${p.osm_id ?? `${lat},${lon}`}`,
        name: p.name,
        detail: [...new Set(parts)].join(', '),
        lat,
        lon,
        kind: `${p.osm_key ?? ''}=${p.osm_value ?? ''}`,
      },
    ];
  });
}
