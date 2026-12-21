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
  { id: 'peaks', label: 'peaks', visibleByDefault: false },
];

export const defaultVisibleLayers = (): ReadonlySet<string> =>
  new Set(MAP_LAYERS.filter((l) => l.visibleByDefault).map((l) => l.id));
