import { Archives, type UrlOf } from '../../core/data/archives';

type Tile = ImageBitmap | null;

/** Ennyi idő után próbálja újra a sikertelen csempét, ha addig nem tér vissza a kapcsolat. */
const RETRY_MS = 15_000;

interface Entry {
  promise: Promise<Tile>;
  value?: Tile;
}

/**
 * Dekódolt adatcsempék LRU-gyorsítótára (PMTiles → szürkeárnyalatos ImageBitmap).
 * A szinkron `peek` miatt a térkép az előző képet mutathatja, amíg az új betöltődik (nincs villanás).
 */
export class TileCache {
  private readonly archives: Archives;
  private readonly entries = new Map<string, Entry>();

  constructor(
    urlOf: UrlOf,
    private readonly capacity = 768,
  ) {
    this.archives = new Archives(urlOf);
  }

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
        async () => {
          // A kész csempére a térkép újrarajzol, és a hiányzót megint kéri. Várakozás nélkül ez
          // kapcsolat híján végtelen kéréssor lenne; addig a bejegyzés marad, új kérés nem indul.
          await reconnected(RETRY_MS);
          if (this.entries.get(key) === entry) this.entries.delete(key);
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
    const data = await this.archives.tile(path, z, x, y);
    if (!data) return null;
    // A nyers bájtérték kell (0–254 index, 255 nodata), ezért nincs színtér-konverzió.
    return createImageBitmap(new Blob([data], { type: 'image/png' }), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
  }
}

/** Megvárja, amíg a kapcsolat visszatér, de legfeljebb `ms` ideig. */
function reconnected(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(id);
      removeEventListener('online', done);
      resolve();
    };
    const id = setTimeout(done, ms);
    addEventListener('online', done);
  });
}
