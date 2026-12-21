import type {
  ExpressionSpecification,
  Map as MapLibre,
  SymbolLayerSpecification,
} from 'maplibre-gl';

/**
 * Csúcsréteg az alaptérkép saját adatából: az OpenFreeMap csempéi (OpenMapTiles-séma) z7-től
 * tartalmazzák a `mountain_peak` réteget (név nyelvenként, magasság, rang), csak a stílus nem
 * rajzolja. Letöltés és pipeline nélkül, egy MapLibre symbol-réteggel.
 */
export const PEAKS_LAYER = 'mj-peaks';
const SOURCE = 'openmaptiles';
const ICON = 'mj-peak';
const ICON_SIZE = 14; // CSS px; a kép kétszeres felbontású
/** Ekkora körzetben keresünk csúcsot a kattintás körül: ujjal is eltalálható legyen. */
const HIT_RADIUS = 12;

export interface Peak {
  lat: number;
  lon: number;
  name: string;
  /** Méter; az OSM-ben nem minden csúcsnak van. */
  elevation?: number;
}

const nameOf = (lang: string): ExpressionSpecification => [
  'coalesce',
  ['get', `name:${lang}`],
  ['get', 'name'],
];

/** A felirat: név, alatta a magasság a nyelv számformátumával. */
export const peakLabel = (lang: string): ExpressionSpecification => [
  'case',
  ['has', 'ele'],
  ['concat', nameOf(lang), '\n', ['number-format', ['get', 'ele'], { locale: lang }], ' m'],
  nameOf(lang),
];

export function peaksLayer(
  lang: string,
  visible: boolean,
  colors: { text: string; halo: string },
): SymbolLayerSpecification {
  return {
    id: PEAKS_LAYER,
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'mountain_peak',
    minzoom: 7,
    // a nyereg, gerinc, szikla is ebben a rétegben van; csak a csúcsok kellenek
    filter: ['all', ['in', ['get', 'class'], ['literal', ['peak', 'volcano']]], ['has', 'name']],
    layout: {
      visibility: visible ? 'visible' : 'none',
      'symbol-sort-key': ['get', 'rank'], // ütközéskor a jelentősebb csúcs marad
      'icon-image': ICON,
      'icon-anchor': 'bottom',
      'text-field': peakLabel(lang),
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 0.2],
    },
    paint: {
      'text-color': colors.text,
      'text-halo-color': colors.halo,
      'text-halo-width': 1.2,
    },
  };
}

/** A réteg és az ikonja; ha a stílusnak nincs OpenMapTiles-forrása (pl. tesztben), nem csinál semmit. */
export function addPeaksLayer(map: MapLibre, lang: string, visible: boolean): void {
  if (!map.getSource(SOURCE) || map.getLayer(PEAKS_LAYER)) return;
  const colors = { text: cssColor('--mj-text'), halo: cssColor('--mj-surface-raised') };
  if (!map.hasImage(ICON))
    map.addImage(ICON, triangle(colors.text, colors.halo), { pixelRatio: 2 });
  map.addLayer(peaksLayer(lang, visible, colors));
}

/** A kattintás közelében kirajzolt csúcs, ha van. */
export function peakAt(map: MapLibre, x: number, y: number, lang: string): Peak | undefined {
  if (!map.getLayer(PEAKS_LAYER)) return undefined;
  const box: [[number, number], [number, number]] = [
    [x - HIT_RADIUS, y - HIT_RADIUS],
    [x + HIT_RADIUS, y + HIT_RADIUS],
  ];
  const [feature] = map.queryRenderedFeatures(box, { layers: [PEAKS_LAYER] });
  if (feature?.geometry.type !== 'Point') return undefined;
  const [lon, lat] = feature.geometry.coordinates as [number, number];
  const props = feature.properties as Record<string, unknown>;
  const name = props[`name:${lang}`] ?? props['name'];
  const ele = props['ele'];
  return {
    lat,
    lon,
    name: String(name),
    elevation: typeof ele === 'number' ? Math.round(ele) : undefined,
  };
}

/** A token színe feloldva (a `light-dark()` a nyers egyedi tulajdonságban még nincs kiértékelve). */
function cssColor(token: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(${token})`;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

/** Kitöltött háromszög körvonallal, hogy színes index-rétegen is látsszon. */
function triangle(fill: string, outline: string): ImageData {
  const size = ICON_SIZE * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.beginPath();
  ctx.moveTo(size / 2, 3);
  ctx.lineTo(size - 3, size - 3);
  ctx.lineTo(3, size - 3);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}
