import type { Manifest } from '@meteojoy/contracts';

type Source = Manifest['attribution'][number];

const LICENSE_URLS: Record<string, string> = {
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'ODbL-1.0': 'https://opendatacommons.org/licenses/odbl/1-0/',
};

/**
 * Az alaptérkép és a csúcslista forrásai; nem a futáshoz tartoznak, ezért nincsenek a manifestben.
 * A domborzatnál és az erdőborításnál a kiadók kérik a névsort és a feliratot.
 */
const FIXED: readonly Source[] = [
  {
    name: 'OpenStreetMap contributors',
    license: 'ODbL-1.0',
    url: 'https://www.openstreetmap.org/copyright',
  },
  { name: 'OpenMapTiles', license: 'CC-BY-4.0', url: 'https://www.openmaptiles.org/' },
  { name: 'OpenFreeMap', license: 'MIT', url: 'https://openfreemap.org' },
  {
    name: '© ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021)',
    license: 'CC-BY-4.0',
    url: 'https://esa-worldcover.org/',
  },
  {
    name:
      'Terrain Tiles: EU-DEM (Copernicus, European Union), © offene Daten Österreichs, ' +
      '© Kartverket, © Environment Agency, USGS, NOAA',
    license: 'open data',
    url: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
  },
];

/** Minden forrás egyszer, a licence címével: a futásé, majd az állandóké. */
export function allSources(run: readonly Source[]): (Source & { licenseUrl?: string })[] {
  const byUrl = new Map([...run, ...FIXED].map((s) => [s.url, s]));
  return [...byUrl.values()].map((s) => ({ ...s, licenseUrl: LICENSE_URLS[s.license] }));
}

/**
 * A modellek kiadóinak rövid neve a térkép alján. Ez nem kerülhet a panel mögé: az ECMWF a neve
 * jól látható kiírását kéri. Az OpenStreetMap kimarad, az alaptérképnél úgyis ott van.
 */
export function modelNames(run: readonly Source[]): string {
  return run
    .filter((s) => !s.name.includes('OpenStreetMap'))
    .map((s) => /ECMWF|DWD|MeteoSwiss/.exec(s.name)?.[0] ?? s.name)
    .join(', ');
}
