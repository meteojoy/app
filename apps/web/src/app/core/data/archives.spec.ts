import { PMTiles } from 'pmtiles';
import { Archives } from './archives';

describe('Archives', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks again through a new archive, because PMTiles remembers a failed directory', async () => {
    const data = new ArrayBuffer(4);
    const getZxy = vi
      .spyOn(PMTiles.prototype, 'getZxy')
      .mockRejectedValueOnce(new Error('the whole file came back'))
      .mockResolvedValue({ data });
    const archives = new Archives((path) => `https://data.test/${path}`);

    expect(await archives.tile('points.pmtiles', 8, 116, 72)).toBe(data);
    expect(await archives.tile('points.pmtiles', 8, 116, 73)).toBe(data);
    const [failed, retried, next] = getZxy.mock.contexts;
    expect(retried).not.toBe(failed);
    expect(next).toBe(retried);
  });

  it('asks for the address again, because a signed one may have expired', async () => {
    const getZxy = vi
      .spyOn(PMTiles.prototype, 'getZxy')
      .mockRejectedValueOnce(new Error('403'))
      .mockResolvedValue({ data: new ArrayBuffer(4) });
    let signature = 0;
    const archives = new Archives((path) => `https://r2.test/${path}?signature=${++signature}`);
    await archives.tile('premium/x.pmtiles', 8, 0, 0);
    const urls = getZxy.mock.contexts.map((archive) => (archive as PMTiles).source.getKey());
    expect(urls).toEqual([1, 2].map((n) => `https://r2.test/premium/x.pmtiles?signature=${n}`));
  });

  it('gives up after three attempts', async () => {
    const getZxy = vi.spyOn(PMTiles.prototype, 'getZxy').mockRejectedValue(new Error('offline'));
    await expect(new Archives((path) => path).tile('points.pmtiles', 8, 0, 0)).rejects.toThrow(
      'offline',
    );
    expect(getZxy).toHaveBeenCalledTimes(3);
  });
});
