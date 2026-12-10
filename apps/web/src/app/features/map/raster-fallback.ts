import type { Manifest } from '@theweatheronmaps/contracts';
import {
  type Map as MapLibre,
  type RasterTileSource,
  addProtocol,
  removeProtocol,
} from 'maplibre-gl';
import type { IndexLayer } from './frames';
import { INDEX_OPACITY } from './index-tile-layer';
import type { TileCache } from './tile-cache';

type Encoding = IndexLayer['encoding'];

const PROTOCOL = 'twom-index';
const ID = 'index-fallback';
const SIZE = 256;

/**
 * Szürke adatcsempe → színes RGBA, helyben (a shader CPU-s megfelelője, keverés nélkül).
 * `ramp` 256 × 4 bájt (RGBA), a `colormapCanvas` első sora.
 */
export function colorize(
  pixels: Uint8ClampedArray,
  ramp: Uint8ClampedArray,
  encoding: Encoding,
  domain: readonly [number, number] = [0, 100],
): void {
  const [low, high] = domain;
  for (let i = 0; i < pixels.length; i += 4) {
    const raw = pixels[i];
    if (raw === encoding.nodata) {
      pixels[i + 3] = 0;
      continue;
    }
    const t = Math.min(
      Math.max((raw * encoding.scale + encoding.offset - low) / (high - low), 0),
      1,
    );
    const k = Math.round(t * 255) * 4;
    pixels[i] = ramp[k];
    pixels[i + 1] = ramp[k + 1];
    pixels[i + 2] = ramp[k + 2];
    pixels[i + 3] = ramp[k + 3];
  }
}

/**
 * Tartalék WebGL2 nélkül (a deck.gl-nek WebGL2 kell, a MapLibre WebGL1-en is fut): a csempéket a
 * böngésző CPU-n színezi, és a MapLibre sima raszterrétegként rajzolja ki. Időbeli áttűnés nincs,
 * a csúszka a legközelebbi kockát mutatja; a 257-es csempe utolsó sora és oszlopa elmarad
 * (fél pixeles eltolás, szemmel nem látszik).
 *
 * ponytail: a csempék dekódolása `createImageBitmap`-pel megy, ami Safari 15 előtt nincs; ha ott
 * is kell, `<img>`-dekódolásra cserélhető.
 */
export class RasterIndexFallback {
  private encoding?: Encoding;

  constructor(
    private readonly map: MapLibre,
    private readonly cache: TileCache,
    private readonly ramp: Uint8ClampedArray,
  ) {
    addProtocol(PROTOCOL, async ({ url }) => ({ data: await this.tile(url) }));
  }

  /** A kocka kirajzolása; `undefined`: a réteg elrejtése. */
  show(tiles: Manifest['tiles'], layer: IndexLayer | undefined, beforeId?: string): void {
    const source = this.map.getSource<RasterTileSource>(ID);
    if (!layer) {
      if (source) {
        this.map.removeLayer(ID);
        this.map.removeSource(ID);
      }
      return;
    }
    this.encoding = layer.encoding;
    const url = `${PROTOCOL}://${layer.path}/{z}/{x}/{y}`;
    if (source) {
      source.setTiles([url]);
      return;
    }
    this.map.addSource(ID, {
      type: 'raster',
      tiles: [url],
      tileSize: SIZE,
      minzoom: tiles.min_zoom,
      maxzoom: tiles.max_zoom,
      bounds: tiles.bounds,
    });
    this.map.addLayer(
      {
        id: ID,
        type: 'raster',
        source: ID,
        // a deck.gl az opacity-t gammakorrigálja (opacity^(1/2,2)); így a két rajzoló egyforma
        paint: { 'raster-opacity': INDEX_OPACITY ** (1 / 2.2), 'raster-fade-duration': 0 },
      },
      beforeId,
    );
  }

  destroy(): void {
    removeProtocol(PROTOCOL);
  }

  private async tile(url: string): Promise<ArrayBuffer> {
    const match = /^twom-index:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)$/.exec(url);
    if (!match || !this.encoding) throw new Error(`Invalid tile URL: ${url}`);
    const [, path, z, x, y] = match;
    const bitmap = await this.cache.load(path, +z, +x, +y);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx && bitmap) {
      ctx.drawImage(bitmap, 0, 0);
      const image = ctx.getImageData(0, 0, SIZE, SIZE);
      colorize(image.data, this.ramp, this.encoding);
      ctx.putImageData(image, 0, 0);
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (!blob) throw new Error('Tile encoding failed');
    return blob.arrayBuffer();
  }
}
