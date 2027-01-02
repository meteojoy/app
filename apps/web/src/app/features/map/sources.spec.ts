import { allSources, modelNames } from './sources';

const CC = 'CC-BY-4.0';
const RUN = [
  { name: 'ECMWF open data', license: CC, url: 'https://www.ecmwf.int/' },
  { name: 'Deutscher Wetterdienst (DWD) open data', license: CC, url: 'https://www.dwd.de/' },
  { name: 'Source: MeteoSwiss', license: CC, url: 'https://opendatadocs.meteoswiss.ch/' },
  { name: 'Some new model', license: 'X', url: 'https://example.com/' },
  {
    name: 'OpenStreetMap contributors',
    license: 'ODbL-1.0',
    url: 'https://www.openstreetmap.org/copyright',
  },
];

describe('data sources', () => {
  it('names every model provider on the map, in short', () => {
    expect(modelNames(RUN)).toBe('ECMWF, DWD, MeteoSwiss, Some new model');
  });

  it('lists each source once, with the fixed ones and the licence links', () => {
    const sources = allSources(RUN);
    expect(sources.map((s) => s.name)).toEqual([
      ...RUN.map((s) => s.name),
      'OpenMapTiles',
      'OpenFreeMap',
      expect.stringContaining('ESA WorldCover'),
      expect.stringContaining('Terrain Tiles'),
    ]);
    expect(sources[0]?.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/');
    expect(sources[3]?.licenseUrl).toBeUndefined();
  });
});
