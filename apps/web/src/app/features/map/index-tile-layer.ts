import { TileLayer, type TileLayerProps } from '@deck.gl/geo-layers';
import type { Manifest } from '@meteojoy/contracts';
import type { Blend, IndexLayer, PredictabilityLayer, ReplacementLayer } from './frames';
import { IndexBitmapLayer } from './index-bitmap-layer';
import { type Bounds, tileClip } from './region';
import type { TileCache } from './tile-cache';

/** Az index-réteg átlátszósága: az alaptérkép (utak, települések) alatta is látszik. */
export const INDEX_OPACITY = 0.8;
/** Bizonytalanság bekapcsolva: a 0 %-os predictability átlátszatlansága; a 100 %-osé 1. */
export const UNCERTAIN_OPACITY = 0.5;

type Tile = ImageBitmap | null;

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
  id: string;
  tiles: Manifest['tiles'];
  blend: Blend<IndexLayer> | Blend<ReplacementLayer>;
  /** A színskála két vége a réteg mértékegységében; alapból az index 0–100-a. */
  domain?: [number, number];
  /** A két kocka predictability-rétege, ha a bizonytalanság be van kapcsolva és mindkettőnek van. */
  certainty?: { from: PredictabilityLayer; to: PredictabilityLayer };
  /** A réteg a téglalapnak csak a belsejében (1) vagy csak azon kívül (−1) látszik. */
  clip?: { bounds: Bounds; side: 1 | -1 };
  /** A következő kocka rétegei; a csempéiket előre betöltjük, hogy a lejátszás ne akadjon. */
  prefetch: readonly string[];
  cache: TileCache;
  colormap: HTMLCanvasElement;
  /** Betöltött csempék száma; ha nő, a csempéket újra kell rajzolni. */
  loaded: number;
  /** Ha egy csempe betöltődött: új rajzolás kell. */
  onTileLoad: () => void;
  /** Az alaptérkép első feliratrétege: az index alá kerül, a feliratok fölötte maradnak. */
  beforeId?: string;
  /**
   * Csempénként az utoljára kirajzolt képek (index, következő index, és ha van, a két
   * predictability); az új kocka betöltéséig ez látszik.
   */
  shown: Map<string, readonly Tile[]>;
}

/**
 * Az index-réteg: a csempéket a `TileCache` adja, nem a TileLayer, így a csempék időkocka-váltáskor
 * nem tűnnek el – amíg az új kép töltődik, a régi marad kint.
 */
export function indexTileLayer(o: IndexTileLayerOptions) {
  const { from, to, mix } = o.blend;
  const paths = [
    from.path,
    to.path,
    ...(o.certainty ? [o.certainty.from, o.certainty.to] : []).map((l) => l.path),
  ];
  const props: TileLayerProps<TileIndex> & { beforeId?: string } = {
    id: o.id,
    data: null,
    opacity: INDEX_OPACITY,
    beforeId: o.beforeId,
    minZoom: o.tiles.min_zoom,
    maxZoom: o.tiles.max_zoom,
    extent: o.tiles.bounds,
    tileSize: 256,
    getTileData: ({ index }) => index,
    updateTriggers: { renderSubLayers: [...paths, mix, o.loaded, o.clip?.side] },
    renderSubLayers: (sub) => {
      const { x, y, z } = sub.tile.index;
      const key = `${z}/${x}/${y}`;
      const tiles = paths.map((path) => {
        const tile = o.cache.peek(path, z, x, y);
        if (tile === undefined) void o.cache.load(path, z, x, y).then(o.onTileLoad);
        return tile;
      });
      for (const path of o.prefetch) void o.cache.load(path, z, x, y);
      if (tiles.every((t) => t !== undefined)) o.shown.set(key, tiles as Tile[]);
      const [image, nextImage, certaintyImage = null, nextCertaintyImage = null] =
        o.shown.get(key) ?? [];
      if (!image || !nextImage) return null;
      const certain = !!certaintyImage && !!nextCertaintyImage;
      const encoding = o.certainty?.from.encoding;
      const { west, south, east, north } = sub.tile.bbox as Bbox;
      return new IndexBitmapLayer({
        id: `${sub.id}-bitmap`,
        // a TileLayer nem adja tovább magától; bizonytalansággal a shader adja az átlátszatlanságot
        opacity: certain ? 1 : sub.opacity,
        image,
        nextImage,
        colormap: o.colormap,
        bounds: [west, south, east, north],
        blend: mix,
        nodata: from.encoding.nodata,
        scale: from.encoding.scale,
        offset: from.encoding.offset,
        ...(o.domain && { domain: o.domain }),
        certain,
        certaintyImage: certaintyImage ?? image,
        nextCertaintyImage: nextCertaintyImage ?? nextImage,
        ...(encoding && { certaintyEncoding: encoding }),
        certaintyOpacity: [UNCERTAIN_OPACITY, INDEX_OPACITY],
        ...(o.clip && { clip: tileClip(o.clip.bounds, x, y, z), clipSide: o.clip.side }),
      });
    },
  };
  return new TileLayer<TileIndex>(props);
}

/**
 * A színskála textúrája a CSS-tokenekből (`--mj-index-0` … `--mj-index-100`), 256 × 1 px. A
 * `positions` a színek helye 0–1 között; alapból egyenletes.
 */
export function colormapCanvas(
  stops: readonly string[],
  positions = stops.map((_, i) => i / (stops.length - 1)),
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 256, 0);
    stops.forEach((color, i) => gradient.addColorStop(positions[i]!, color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 1);
  }
  return canvas;
}
