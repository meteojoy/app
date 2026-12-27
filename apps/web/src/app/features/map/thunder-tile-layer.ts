import { TileLayer, type TileLayerProps } from '@deck.gl/geo-layers';
import type { Manifest } from '@meteojoy/contracts';
import type { ThunderLayer } from './frames';
import { HatchBitmapLayer } from './hatch-bitmap-layer';
import { THUNDER_FROM } from './thunder';
import type { TileCache } from './tile-cache';

/** A zivatar esélye (%), ahonnan csíkozunk, és ahol a csíkozás a legerősebb. */
const THUNDER_DOMAIN: [number, number] = [THUNDER_FROM, 50];

type Tile = ImageBitmap | null;

export interface ThunderTileLayerOptions {
  tiles: Manifest['tiles'];
  /** A két kocka zivatarrétege; ahol sehol nincs esély, a futás nem ír réteget. */
  from: ThunderLayer | undefined;
  to: ThunderLayer | undefined;
  mix: number;
  /** A következő kocka rétege, előtöltésre. */
  prefetch: ThunderLayer | undefined;
  cache: TileCache;
  /** Csupa nodata csempe a hiányzók helyére. */
  empty: HTMLCanvasElement;
  stripe: [number, number, number];
  loaded: number;
  onTileLoad: () => void;
  beforeId?: string;
  /** Csempénként az utoljára kirajzolt két kép; az új kocka betöltéséig ez látszik. */
  shown: Map<string, readonly Tile[]>;
}

/** A zivatar esélye csíkozásként az index fölött; a csempéket ugyanúgy a `TileCache` adja. */
export function thunderTileLayer(o: ThunderTileLayerOptions) {
  const layers = [o.from, o.to];
  const encoding = (o.from ?? o.to)?.encoding;
  const props: TileLayerProps<{ x: number; y: number; z: number }> & { beforeId?: string } = {
    id: 'thunder',
    data: null,
    beforeId: o.beforeId,
    minZoom: o.tiles.min_zoom,
    maxZoom: o.tiles.max_zoom,
    extent: o.tiles.bounds,
    tileSize: 256,
    getTileData: ({ index }) => index,
    updateTriggers: { renderSubLayers: [o.from?.path, o.to?.path, o.mix, o.loaded] },
    renderSubLayers: (sub) => {
      const { x, y, z } = sub.tile.index;
      const key = `${z}/${x}/${y}`;
      const tiles = layers.map((layer) => {
        if (!layer) return null;
        const tile = o.cache.peek(layer.path, z, x, y);
        if (tile === undefined) void o.cache.load(layer.path, z, x, y).then(o.onTileLoad);
        return tile;
      });
      if (o.prefetch) void o.cache.load(o.prefetch.path, z, x, y);
      if (tiles.every((t) => t !== undefined)) o.shown.set(key, tiles as Tile[]);
      const [image, nextImage] = o.shown.get(key) ?? [];
      if (!encoding || (!image && !nextImage)) return null;
      const { west, south, east, north } = sub.tile.bbox as Record<string, number>;
      return new HatchBitmapLayer({
        id: `${sub.id}-hatch`,
        image: image ?? o.empty,
        nextImage: nextImage ?? o.empty,
        bounds: [west!, south!, east!, north!],
        blend: o.mix,
        nodata: encoding.nodata,
        scale: encoding.scale,
        offset: encoding.offset,
        domain: THUNDER_DOMAIN,
        stripe: o.stripe,
      });
    },
  };
  return new TileLayer(props);
}
