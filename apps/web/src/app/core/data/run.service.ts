import { httpResource } from '@angular/common/http';
import {
  DestroyRef,
  InjectionToken,
  Service,
  computed,
  inject,
  isDevMode,
  linkedSignal,
} from '@angular/core';
import type { Latest, Manifest, PremiumUrlsResponse } from '@meteojoy/contracts';
import { Premium } from '../account/account';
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

/** Ennyivel a lejáratuk előtt kérünk új aláírt címeket. */
const RENEW_MS = 60 * 60_000;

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

/** A futás Premium-fájljai: ezekhez aláírt cím kell. */
export function premiumPaths(manifest: Manifest): string[] {
  const { layers, points, peaks, trips } = manifest;
  return [...layers, ...(points?.packs ?? []), ...(peaks?.packs ?? []), ...(trips ?? [])]
    .filter(({ access }) => access === 'premium')
    .map(({ path }) => path);
}

/** A legutóbbi publikált futás: előbb a `latest.json`, abból a manifest. */
@Service()
export class RunService {
  readonly baseUrl = inject(DATA_URL);
  private readonly premium = inject(Premium);
  /** A pont- és csúcscsomagok csempéi; az archívumok fejlécét a munkamenet idejére megjegyzi. */
  private readonly tiles = new TileFetcher((path) => this.urlOf(path));
  readonly pointReader = new PointReader(this.tiles);
  readonly peakReader = new PeakReader(this.tiles);

  private readonly latest = httpResource(() => `${this.baseUrl}free/latest.json`, {
    parse: checked<Latest>(SCHEMA_VERSION),
  });

  /**
   * Az utolsó sikeresen betöltött `latest.json`: egy elbukott frissítés nem viszi el a futást, a
   * változatlan pedig nem tölti újra a manifestet.
   */
  private readonly current = linkedSignal<Latest | undefined, Latest | undefined>({
    source: () => (this.latest.hasValue() ? this.latest.value() : undefined),
    computation: (latest, previous) => latest ?? previous?.value,
    equal: (a, b) => a?.manifest === b?.manifest && a?.published_at === b?.published_at,
  });

  private readonly loaded = httpResource(
    () => {
      const latest = this.current();
      return latest && `${this.baseUrl}${latest.manifest}`;
    },
    { parse: checked<Manifest>(SCHEMA_VERSION) },
  );

  /**
   * Amíg az új futás töltődik (vagy ha nem sikerül), a régi marad: a felület ebből épül, és nélküle
   * a nyitott panelek a félig kitöltött űrlapokkal együtt eltűnnének.
   */
  readonly manifest = linkedSignal<Manifest | undefined, Manifest | undefined>({
    source: () => (this.loaded.hasValue() ? this.loaded.value() : undefined),
    computation: (manifest, previous) => manifest ?? previous?.value,
  }).asReadonly();

  /** A futás Premium-fájljainak aláírt címei; csak akkor kérjük, ha a felhasználónak jár. */
  private readonly signed = httpResource<PremiumUrlsResponse>(() => {
    const manifest = this.manifest();
    const paths = manifest && this.premium.until() ? premiumPaths(manifest) : [];
    return paths.length ? { url: '/api/premium/urls', method: 'POST', body: { paths } } : undefined;
  });
  /** A 6–15. nap letölthető. */
  readonly unlocked = computed(() => this.signed.hasValue());

  /** Egy fájl címe; a Premium-fájloké aláírt. */
  readonly urlOf = (path: string): string =>
    (this.signed.hasValue() ? this.signed.value().urls[path] : undefined) ?? this.baseUrl + path;

  /** Csak akkor hiba, ha nincs mit mutatni. */
  readonly error = () =>
    this.manifest() ? undefined : (this.loaded.error() ?? this.latest.error());

  constructor() {
    const reload = () => {
      this.latest.reload();
      // változatlan `latest.json` mellett az elbukott kéréseket más nem próbálná újra
      if (this.loaded.error()) this.loaded.reload();
      const expires = this.signed.hasValue() ? Date.parse(this.signed.value().expires) : Infinity;
      if (this.signed.error() || expires - Date.now() < RENEW_MS) this.signed.reload();
    };
    const id = setInterval(reload, REFRESH_MS);
    addEventListener('online', reload); // offline a mentett futás látszik, ne várjon tovább
    inject(DestroyRef).onDestroy(() => {
      clearInterval(id);
      removeEventListener('online', reload);
    });
  }
}
