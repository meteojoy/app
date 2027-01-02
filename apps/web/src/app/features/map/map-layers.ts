import { RAW_VARIABLES } from './scales';

/**
 * A rétegválasztó elemei. Új réteg itt kap egy leírót, a térképoldal `renderLayers`-e pedig egy
 * rajzolót; a választó felülete magától bővül.
 */
export interface MapLayerOption {
  id: string;
  /** Fordítási kulcs a `map.layers` alatt. */
  label: string;
  visibleByDefault: boolean;
  /** Az index színei helyett látszik; ezekből egyszerre csak egy lehet bekapcsolva. */
  replacesIndex?: true;
  /** Nyers időjárás: a választóban közös legördülő listában van. */
  raw?: true;
}

export const MAP_LAYERS: readonly MapLayerOption[] = [
  { id: 'index', label: 'index', visibleByDefault: true },
  // az index átlátszósága a predictability-ből (ENS); ahol nincs, az index a szokásos
  { id: 'uncertainty', label: 'uncertainty', visibleByDefault: true },
  // a zivatar esélye piros csíkozásként az index fölött
  { id: 'thunder', label: 'thunder', visibleByDefault: true },
  // a tevékenység külön veszélye (pl. jeges út) kék csíkozásként; csak ahol van ilyen
  { id: 'warning', label: 'warning', visibleByDefault: true },
  // hol javult és hol romlott a nap indexe a tegnapi előrejelzéshez képest
  { id: 'change', label: 'change', visibleByDefault: false, replacesIndex: true },
  // a becsült napsütéses órák
  { id: 'sunshine', label: 'sunshine', visibleByDefault: false, replacesIndex: true },
  // az előrejelzés megbízhatósága színnel; ugyanaz az érték, mint a bizonytalanság-átlátszóságé
  { id: 'certainty', label: 'certainty', visibleByDefault: false, replacesIndex: true },
  // az előrejelzés változói (pipeline: `RAW_LAYERS`), skálájuk a `scales.ts`-ben
  ...RAW_VARIABLES.map((id): MapLayerOption => ({
    id,
    label: id,
    visibleByDefault: false,
    replacesIndex: true,
    raw: true,
  })),
  { id: 'peaks', label: 'peaks', visibleByDefault: false },
  // a futás részletes régiója (Alpok) finomabb rácson; csak akkor választható, ha a futásban van
  { id: 'detail', label: 'detail', visibleByDefault: false },
];

export const defaultVisibleLayers = (): ReadonlySet<string> =>
  new Set(MAP_LAYERS.filter((l) => l.visibleByDefault).map((l) => l.id));
