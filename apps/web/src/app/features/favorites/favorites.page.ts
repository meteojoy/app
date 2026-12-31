import {
  Component,
  ElementRef,
  Injector,
  type Resource,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  resource,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import type { Layer, Manifest } from '@meteojoy/contracts';
import { RunService } from '../../core/data/run.service';
import { type Favorite, Favorites, favoriteKey } from '../../core/favorites/favorites';
import { Clock } from '../../core/time/clock';
import { longDay } from '../../core/time/local-day';
import { SheetHandle } from '../../core/ui/sheet-handle';
import { MapHost, type MapPanel } from '../map/map-host';
import { pointSubtitle } from '../point/point-panel';
import { rankOn } from '../trips/nearby';
import { RankList, type RankRow, dayIndex } from '../trips/rank-list';
import { Sheet } from '../trips/sheet';
import { type FavoriteForecast, favoriteDays } from './favorite-days';

/**
 * A kedvenc helyek a kiválasztott napi index szerint rangsorolva (ADR-0023). Az értékek a
 * pontcsomagból jönnek, ugyanazok, mint a hely buborékjában; a nap közös a térképével. Premiummal a
 * 6–15. nap is a listán van.
 */
@Component({
  selector: 'mj-favorites-page',
  imports: [RankList, RouterLink, SheetHandle, TranslocoDirective],
  templateUrl: './favorites.page.html',
  styleUrls: ['../../core/ui/panel.scss', '../trips/trips.page.scss', './favorites.page.scss'],
  host: { '[attr.data-sheet]': 'sheet.size()' },
})
export default class FavoritesPage implements MapPanel {
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly map = inject(MapHost);
  protected readonly favorites = inject(Favorites);
  private readonly run = inject(RunService);
  private readonly clock = inject(Clock);
  private readonly transloco = inject(TranslocoService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly sheet = new Sheet();

  protected readonly forecasts = this.forecastsOf('free');
  private readonly later = this.forecastsOf('premium');
  private readonly loaded = { free: keepLast(this.forecasts), premium: keepLast(this.later) };

  /**
   * A csomagok a napjaikkal; a futás napja éjfél után már tegnap, az nem kell. Amíg a 6–15. nap
   * töltődik, vagy ha nem sikerül, csak az első napok látszanak.
   */
  private readonly packs = computed(() => {
    const today = this.clock.today();
    const packs = this.map.manifest()?.points?.packs;
    return (['free', 'premium'] as const).flatMap((access) => {
      const forecasts = this.loaded[access]();
      const pack = packs?.find((p) => p.access === access);
      const shown = access === 'free' || (this.run.unlocked() && forecasts);
      return pack && shown ? [{ forecasts, days: pack.days.filter((day) => day >= today) }] : [];
    });
  });
  protected readonly days = computed(() => this.packs().flatMap(({ days }) => days));
  private readonly current = computed(() => dayIndex(this.days(), this.map.day()));
  protected readonly dayName = computed(() =>
    longDay(this.days()[this.current()], this.map.lang()),
  );

  private readonly places = computed(() => {
    const manifest = this.map.manifest();
    const activity = this.map.activity();
    const packs = this.packs();
    if (!manifest || !activity) return [];
    return this.favorites.list().flatMap((place) => {
      const id = favoriteKey(place);
      if (!packs[0]?.forecasts?.has(id)) return [];
      const parts = packs.map(({ forecasts, days }) =>
        favoriteDays(manifest, forecasts?.get(id) ?? NOTHING, activity, place, days),
      );
      return {
        ...place,
        id,
        index: parts.flatMap((part) => part.index),
        predictability: parts.flatMap((part) => part.predictability),
        summit: parts.some((part) => part.summit),
      };
    });
  });
  protected readonly rows = computed((): RankRow[] => {
    const lang = this.map.lang();
    const day = this.current();
    const t = (key: string, params = {}) => this.transloco.translate<string>(key, params, lang);
    return rankOn(this.places(), day).map((place) => {
      const share = place.predictability[day];
      let meta = '';
      if (place.summit) meta = t('favorites.summit');
      else if (share != null) meta = t('nearby.share', { value: share });
      return {
        ...place,
        name:
          place.name ??
          (place.near ? t('map.point.near', { name: place.near }) : pointSubtitle(place, lang)),
        meta,
      };
    });
  });

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
    // nyitáskor minden kedvenc a térkép szabad részébe kerül
    const injector = inject(Injector);
    effect(() => {
      if (!this.map.mapInstance()) return;
      const places = untracked(this.favorites.list);
      afterNextRender(() => this.map.fit(places), { injector });
    });
  }

  /** A hely a térképen, a kiválasztott napon; mobilon a lap félreáll. */
  protected show({ id }: RankRow): void {
    const place = this.favorites.list().find((p) => favoriteKey(p) === id);
    if (!place) return;
    this.map.show(place, this.days()[this.current()]);
    if (!this.map.desktop()) this.sheet.size.set('peek');
  }

  protected remove(row: RankRow): void {
    this.favorites.toggle(row);
    this.heading()?.nativeElement.focus({ preventScroll: true }); // a gomb a sorával eltűnt
  }

  /**
   * Minden kedvenc előrejelzése egy hozzáférési szint csomagjaiból.
   * ponytail: helyenként pár kis csempe egyszerre; több száz kedvencnél sorba kell állítani
   */
  private forecastsOf(access: Layer['access']) {
    return resource({
      params: () => {
        if (access === 'premium' && !this.run.unlocked()) return undefined;
        const manifest = this.map.manifest();
        return manifest?.points && { manifest, places: this.favorites.list() };
      },
      loader: async ({ params: { manifest, places } }): Promise<Forecasts> => {
        const loaded = places.map(
          async (place) => [favoriteKey(place), await this.load(manifest, access, place)] as const,
        );
        return new Map(await Promise.all(loaded));
      },
    });
  }

  private async load(
    { points, peaks }: Manifest,
    access: Layer['access'],
    place: Favorite,
  ): Promise<FavoriteForecast> {
    const pack = points?.packs.find((p) => p.access === access);
    const peakPack = peaks?.packs.find((p) => p.access === access);
    const [series, peak] = await Promise.all([
      points && pack ? this.run.pointReader.at(points, pack, place.lat, place.lon) : null,
      peaks && peakPack ? this.run.peakReader.at(peaks, peakPack, place) : null,
    ]);
    return { series, peak };
  }
}

type Forecasts = ReadonlyMap<string, FavoriteForecast>;
const NOTHING: FavoriteForecast = { series: null, peak: null };

/** Amíg a módosult lista újratöltődik, az előző marad, hogy a sorok ne villanjanak. */
const keepLast = (forecasts: Resource<Forecasts | undefined>) =>
  linkedSignal<Forecasts | undefined, Forecasts | undefined>({
    source: () => (forecasts.hasValue() ? forecasts.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });
