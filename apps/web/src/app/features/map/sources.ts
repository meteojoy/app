import type { Manifest } from '@meteojoy/contracts';

type Source = Manifest['attribution'][number];

const LICENSE_URLS: Record<string, string> = {
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'ODbL-1.0': 'https://opendatacommons.org/licenses/odbl/1-0/',
};

/** Az alaptérkép forrásai; a futástól függetlenül mindig kellenek. */
const BASEMAP: readonly Source[] = [
  {
    name: 'OpenStreetMap contributors',
    license: 'ODbL-1.0',
    url: 'https://www.openstreetmap.org/copyright',
  },
  { name: 'OpenMapTiles', license: 'CC-BY-4.0', url: 'https://www.openmaptiles.org/' },
  { name: 'OpenFreeMap', license: 'MIT', url: 'https://openfreemap.org' },
];

/** Minden forrás egyszer, a licence címével: a futásé, majd az alaptérképé. */
export function allSources(run: readonly Source[]): (Source & { licenseUrl?: string })[] {
  const byUrl = new Map([...run, ...BASEMAP].map((s) => [s.url, s]));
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
