import type { GeoJSONSource, Map as MapLibre } from 'maplibre-gl';
import { sunPosition } from '../point/sun';
import { cssColor } from './css-color';

/**
 * Éjszaka a térképen: órás nézetben, nappali tevékenységnél a sötét oldalt (ahol a nap a horizont
 * alatt van) halvány fátyol takarja, mert ott az index nem értelmes. A határ ugyanaz, mint a
 * buboréknál és a pipeline napi értékénél.
 */
const NIGHT = 'mj-night';
const LON_STEP = 2; // fok; a terminátor sima görbe, ennél sűrűbb mintavétel nem látszik
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/** A sötét oldal sokszöge: a terminátor hosszúsági körönként, a sötét pólusig zárva. */
export function nightPolygon(time: Date): GeoJSON.Feature<GeoJSON.Polygon> {
  const { declination, hourAngle } = sunPosition(time);
  // napéjegyenlőségkor a deklináció majdnem 0, és a képlet elfajul: egy hajszállal eltoljuk
  const tanDecl = Math.tan(Math.abs(declination) < 1e-6 ? 1e-6 : declination);
  const ring: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += LON_STEP) {
    const h = (hourAngle(lon) * Math.PI) / 180;
    // a magasság 0: sin φ · sin δ + cos φ · cos δ · cos h = 0
    ring.push([lon, (Math.atan(-Math.cos(h) / tanDecl) * 180) / Math.PI]);
  }
  const pole = declination > 0 ? -90 : 90; // északi nyáron a déli sark van sötétben
  ring.push([180, pole], [-180, pole], ring[0]!);
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

/**
 * A fátyol rétege a stílus végére, az alaptérkép feliratai fölé: így az index-réteget mindig takarja,
 * bárhová szúrja be azt a deck.gl. Ami utána jön (a csúcsréteg), az éles marad.
 */
export function addNightLayer(map: MapLibre): void {
  if (map.getLayer(NIGHT)) return;
  map.addSource(NIGHT, { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: NIGHT,
    type: 'fill',
    source: NIGHT,
    paint: { 'fill-color': cssColor('--mj-night'), 'fill-antialias': false },
  });
}

/** A fátyol az adott időpontra; `null`: nincs fátyol (napi nézet vagy éjjel-nappal értelmes tevékenység). */
export function showNight(map: MapLibre, time: Date | null): void {
  map.getSource<GeoJSONSource>(NIGHT)?.setData(time ? nightPolygon(time) : EMPTY);
}
