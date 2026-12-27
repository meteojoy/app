/**
 * A rétegválasztó elemei. Új réteg (T1: nyers változók, T2: bizonytalanság-átlátszóság) itt kap egy
 * leírót, a térképoldal `renderLayers`-e pedig egy rajzolót; a választó felülete magától bővül.
 */
export interface MapLayerOption {
  id: string;
  /** Fordítási kulcs a `map.layers` alatt. */
  label: string;
  visibleByDefault: boolean;
}

export const MAP_LAYERS: readonly MapLayerOption[] = [
  { id: 'index', label: 'index', visibleByDefault: true },
  // az index átlátszósága a predictability-ből (ENS); ahol nincs, az index a szokásos
  { id: 'uncertainty', label: 'uncertainty', visibleByDefault: true },
  // a zivatar esélye piros csíkozásként az index fölött
  { id: 'thunder', label: 'thunder', visibleByDefault: true },
  // a becsült napsütéses órák az index színei helyett; csak napi nézetben van
  { id: 'sunshine', label: 'sunshine', visibleByDefault: false },
  { id: 'peaks', label: 'peaks', visibleByDefault: false },
  // a futás részletes régiója (Alpok) finomabb rácson; csak akkor választható, ha a futásban van
  { id: 'detail', label: 'detail', visibleByDefault: false },
];

export const defaultVisibleLayers = (): ReadonlySet<string> =>
  new Set(MAP_LAYERS.filter((l) => l.visibleByDefault).map((l) => l.id));
