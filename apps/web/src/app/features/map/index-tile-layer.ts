import { TileLayer, type TileLayerProps } from '@deck.gl/geo-layers';
import type { Manifest } from '@theweatheronmaps/contracts';
import type { Blend } from './frames';
import { IndexBitmapLayer } from './index-bitmap-layer';
import type { TileCache } from './tile-cache';

/** Az index-réteg átlátszósága: az alaptérkép (utak, települések) alatta is látszik. */
export const INDEX_OPACITY = 0.8;

interface TileIndex {
  x: number;
  y: number;
  z: number;
}

interface Bbox {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface IndexTileLayerOptions {
  tiles: Manifest['tiles'];
  blend: Blend;
  /** A következő kocka; a csempéit előre betöltjük, hogy a lejátszás ne akadjon. */
  prefetch?: Blend['to'];
  cache: TileCache;
  colormap: HTMLCanvasElement;
  /** Betöltött csempék száma; ha nő, a csempéket újra kell rajzolni. */
  loaded: number;
  /** Ha egy csempe betöltődött: új rajzolás kell. */
  onTileLoad: () => void;
  /** Az alaptérkép első feliratrétege: az index alá kerül, a feliratok fölötte maradnak. */
  beforeId?: string;
  /** Csempénként az utoljára kirajzolt képpár; az új kocka betöltéséig ez látszik. */
  shown: Map<string, [ImageBitmap | null, ImageBitmap | null]>;
}

/**
 * Az index-réteg: a csempéket a `TileCache` adja, nem a TileLayer, így a csempék időkocka-váltáskor
 * nem tűnnek el – amíg az új kép töltődik, a régi marad kint.
 */
export function indexTileLayer(o: IndexTileLayerOptions) {
  const { from, to, mix } = o.blend;
  const props: TileLayerProps<TileIndex> & { beforeId?: string } = {
    id: 'index',
    data: null,
    opacity: INDEX_OPACITY,
    beforeId: o.beforeId,
    minZoom: o.tiles.min_zoom,
    maxZoom: o.tiles.max_zoom,
    extent: o.tiles.bounds,
    tileSize: 256,
    getTileData: ({ index }) => index,
    updateTriggers: { renderSubLayers: [from.path, to.path, mix, o.loaded] },
    renderSubLayers: (sub) => {
      const { x, y, z } = sub.tile.index;
      const key = `${z}/${x}/${y}`;
      const pair = [from.path, to.path].map((path) => {
        const tile = o.cache.peek(path, z, x, y);
        if (tile === undefined) void o.cache.load(path, z, x, y).then(o.onTileLoad);
        return tile;
      });
      if (o.prefetch) void o.cache.load(o.prefetch.path, z, x, y);
      const [a, b] = pair;
      if (a !== undefined && b !== undefined) o.shown.set(key, [a, b]);
      const [image, nextImage] = o.shown.get(key) ?? [null, null];
      if (!image || !nextImage) return null;
      const { west, south, east, north } = sub.tile.bbox as Bbox;
      return new IndexBitmapLayer({
        id: `${sub.id}-bitmap`,
        opacity: sub.opacity, // a TileLayer nem adja tovább magától
        image,
        nextImage,
        colormap: o.colormap,
        bounds: [west, south, east, north],
        blend: mix,
        nodata: from.encoding.nodata,
        scale: from.encoding.scale,
        offset: from.encoding.offset,
      });
    },
  };
  return new TileLayer<TileIndex>(props);
}

/** A színskála textúrája a CSS-tokenekből (`--twom-index-0` … `--twom-index-100`), 256 × 1 px. */
export function colormapCanvas(stops: readonly string[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 256, 0);
    stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 1);
  }
  return canvas;
}
