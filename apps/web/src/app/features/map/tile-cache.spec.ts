import { Archives } from '../../core/data/archives';
import { TileCache } from './tile-cache';

describe('TileCache', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const urlOf = (path: string) => path;
  /** Mint a térkép: kész csempére újrarajzol, és a hiányzót megint kéri. */
  function draw(cache: TileCache) {
    if (cache.peek('day.pmtiles', 5, 17, 11) === undefined)
      void cache.load('day.pmtiles', 5, 17, 11).then(() => draw(cache));
  }

  it('waits before it asks for a failed tile again', async () => {
    const tile = vi.spyOn(Archives.prototype, 'tile').mockRejectedValue(new Error('offline'));
    const cache = new TileCache(urlOf);
    draw(cache);
    draw(cache); // közben másért is újrarajzolhat
    await vi.advanceTimersByTimeAsync(14_000);
    expect(tile).toHaveBeenCalledTimes(1);
    tile.mockResolvedValue(undefined); // ne maradjon várakozó csempe a következő tesztre
    await vi.advanceTimersByTimeAsync(2000);
    expect(tile).toHaveBeenCalledTimes(2);
  });

  it('asks again as soon as the connection is back', async () => {
    const tile = vi
      .spyOn(Archives.prototype, 'tile')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined); // nincs ilyen csempe: kész, üres
    const cache = new TileCache(urlOf);
    draw(cache);
    await vi.advanceTimersByTimeAsync(1000);
    dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(tile).toHaveBeenCalledTimes(2);
    expect(cache.peek('day.pmtiles', 5, 17, 11)).toBeNull();
  });
});
