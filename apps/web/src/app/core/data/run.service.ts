import { httpResource } from '@angular/common/http';
import {
  DestroyRef,
  InjectionToken,
  Service,
  inject,
  isDevMode,
  linkedSignal,
} from '@angular/core';
import type { Latest, Manifest } from '@meteojoy/contracts';
import { PeakReader } from './peaks';
import { PointReader, TileFetcher } from './points';

/**
 * A pipeline kimenetének gyökere (a bucket `free/` és `premium/` mappái alatta vannak).
 * Fejlesztéskor a `sample-run` mappa szolgálja ki `data/` néven (angular.json), élesben az R2.
 */
export const DATA_URL = new InjectionToken<string>('DATA_URL', {
  factory: () => (isDevMode() ? 'data/' : 'https://data.meteojoy.com/'),
});

/** Ilyen gyakran nézi meg, van-e újabb futás (a nyitva hagyott lap se ragadjon a régin). */
const REFRESH_MS = 10 * 60_000;

/** Ezt a szerződésverziót érti az app (`MANIFEST_SCHEMA_VERSION`). */
export const SCHEMA_VERSION = 1;

/**
 * A pipeline publikálás előtt a JSON Schema ellen validál, ezért itt csak a verziót nézzük.
 * A teljes Zod-validálás a böngészőben kb. 500 kB-tal növelné a térkép csomagját.
 */
export function checked<T extends { schema_version: number }>(expected: number) {
  return (raw: unknown): T => {
    const version = (raw as Partial<T> | null)?.schema_version;
    if (version !== expected) throw new Error(`Unsupported schema_version: ${version}`);
    return raw as T;
  };
}

/** A legutóbbi publikált futás: előbb a `latest.json`, abból a manifest. */
@Service()
export class RunService {
  readonly baseUrl = inject(DATA_URL);
  /** A pont- és csúcscsomagok csempéi; az archívumok fejlécét a munkamenet idejére megjegyzi. */
  private readonly tiles = new TileFetcher(this.baseUrl);
  readonly pointReader = new PointReader(this.tiles);
  readonly peakReader = new PeakReader(this.tiles);

  private readonly latest = httpResource(() => `${this.baseUrl}free/latest.json`, {
    parse: checked<Latest>(SCHEMA_VERSION),
  });

  /** Az utolsó sikeresen betöltött `latest.json`: egy elbukott frissítés nem viszi el a futást. */
  private readonly current = linkedSignal<Latest | undefined, Latest | undefined>({
    source: () => (this.latest.hasValue() ? this.latest.value() : undefined),
    computation: (latest, previous) => latest ?? previous?.value,
  });

  readonly manifest = httpResource(
    () => {
      const latest = this.current();
      return latest && `${this.baseUrl}${latest.manifest}`;
    },
    { parse: checked<Manifest>(SCHEMA_VERSION) },
  );

  readonly error = () =>
    (this.current() ? undefined : this.latest.error()) ?? this.manifest.error();

  constructor() {
    const reload = () => void this.latest.reload();
    const id = setInterval(reload, REFRESH_MS);
    addEventListener('online', reload); // offline a mentett futás látszik, ne várjon tovább
    inject(DestroyRef).onDestroy(() => {
      clearInterval(id);
      removeEventListener('online', reload);
    });
  }
}
