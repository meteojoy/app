import type {
  ExpressionSpecification,
  FillLayerSpecification,
  LayerSpecification,
  Map as MapLibre,
} from 'maplibre-gl';
import { cssColor } from './css-color';

/**
 * Az alaptérkép felső felirattömbje: az utolsó vonal- vagy kitöltésréteg utáni symbol-rétegek. Az index
 * ez alá kerül. Az első felirat elé szúrni nem elég: a `dark` stílusban feliratok ülnek az utak és a
 * határok között, így azok az index fölé kerülnének.
 */
export function topLabels(layers: LayerSpecification[]): LayerSpecification[] {
  let start = layers.length;
  while (start > 0 && layers[start - 1]!.type === 'symbol') start--;
  return layers.slice(start);
}

/**
 * Az alaptérkép nevei a felület nyelvén (Bécs, Szlovénia), ennek híján latin betűkkel; a stílus
 * angolul és helyi írással írná ki őket. Az útszámok (`ref`) maradnak.
 */
export function localizeLabels(map: MapLibre, layers: LayerSpecification[], lang: string): void {
  const name: ExpressionSpecification = [
    'coalesce',
    ['get', `name:${lang}`],
    ['get', 'name:latin'],
    ['get', 'name'],
  ];
  for (const layer of layers) {
    if (layer.type !== 'symbol') continue;
    if (!JSON.stringify(layer.layout?.['text-field'] ?? '').includes('"name')) continue;
    map.setLayoutProperty(layer.id, 'text-field', name);
  }
}

/**
 * A `dark` stílus feliratai szürkék, sötét kontúrral: a világos indexen olvashatatlanok. Ugyanazt a
 * szöveg–kontúr párt kapják, mint a csúcsok, így az index fölött és a sötét térképen is olvashatók.
 */
export function brightenLabels(map: MapLibre, layers: LayerSpecification[]): void {
  const text = cssColor('--mj-text');
  const halo = cssColor('--mj-surface-raised');
  for (const { id } of layers) {
    map.setPaintProperty(id, 'text-color', text);
    map.setPaintProperty(id, 'text-halo-color', halo);
  }
}

/**
 * Az alaptérkép vízfelületei az index fölé is, a felirattömb alá: a pipeline a part menti cellákra
 * is ad indexet (a szigetek és a partsáv miatt), így a szín a valódi partvonalnál áll meg. Az index
 * a visszaadott réteg elé kerül; `undefined`, ha a stílusban nincs vízréteg.
 */
export function addWaterAbove(
  map: MapLibre,
  layers: LayerSpecification[],
  beforeId: string | undefined,
): string | undefined {
  const water = layers.filter(
    (l): l is FillLayerSpecification => l.type === 'fill' && l['source-layer'] === 'water',
  );
  for (const layer of water) map.addLayer({ ...layer, id: `mj-${layer.id}` }, beforeId);
  return water[0] && `mj-${water[0].id}`;
}
