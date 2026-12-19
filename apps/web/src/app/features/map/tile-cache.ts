import { PMTiles } from 'pmtiles';

type Tile = ImageBitmap | null;

interface Entry {
  promise: Promise<Tile>;
  value?: Tile;
}

/**
 * Dekódolt adatcsempék LRU-gyorsítótára (PMTiles → szürkeárnyalatos ImageBitmap).
 * A szinkron `peek` miatt a térkép az előző képet mutathatja, amíg az új betöltődik (nincs villanás).
 */
export class TileCache {
  private readonly archives = new Map<string, PMTiles>();
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly baseUrl: string,
    private readonly capacity = 768,
  ) {}

  /** A kész csempe; `undefined`, ha még nincs betöltve, `null`, ha üres (nincs adat). */
  peek(path: string, z: number, x: number, y: number): Tile | undefined {
    return this.entries.get(`${path}/${z}/${x}/${y}`)?.value;
  }

  load(path: string, z: number, x: number, y: number): Promise<Tile> {
    const key = `${path}/${z}/${x}/${y}`;
    const hit = this.entries.get(key);
    if (hit) {
      this.entries.delete(key); // a Map beszúrási sorrendje adja az LRU-t
      this.entries.set(key, hit);
      return hit.promise;
    }
    const entry: Entry = {
      promise: this.fetch(path, z, x, y).then(
        (tile) => (entry.value = tile),
        () => {
          this.entries.delete(key); // hálózati hibánál a következő kérés újrapróbálja
          return null;
        },
      ),
    };
    this.entries.set(key, entry);
    for (const old of this.entries.keys()) {
      if (this.entries.size <= this.capacity) break;
      this.entries.delete(old);
    }
    return entry.promise;
  }

  private async fetch(path: string, z: number, x: number, y: number): Promise<Tile> {
    let archive = this.archives.get(path);
    if (!archive) {
      archive = new PMTiles(this.baseUrl + path);
      this.archives.set(path, archive);
    }
    const tile = await archive.getZxy(z, x, y);
    if (!tile) return null;
    // A nyers bájtérték kell (0–254 index, 255 nodata), ezért nincs színtér-konverzió.
    return createImageBitmap(new Blob([tile.data], { type: 'image/png' }), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
  }
}
