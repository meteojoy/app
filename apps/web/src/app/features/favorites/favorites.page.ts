import {
  Component,
  ElementRef,
  Injector,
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
import { RunService } from '../../core/data/run.service';
import { type Favorite, Favorites, favoriteKey } from '../../core/favorites/favorites';
import { localDay } from '../../core/time/local-day';
import { SheetHandle } from '../../core/ui/sheet-handle';
import { MapHost, type MapPanel } from '../map/map-host';
import { pointSubtitle } from '../point/point-panel';
import { rankOn } from '../trips/nearby';
import { RankList, type RankRow, dayIndex, longDay } from '../trips/rank-list';
import { Sheet } from '../trips/sheet';
import { type FavoriteForecast, favoriteDays } from './favorite-days';

/**
 * A kedvenc helyek a kiválasztott napi index szerint rangsorolva (ADR-0023). Az értékek a
 * pontcsomagból jönnek, ugyanazok, mint a hely buborékjában; a nap közös a térképével.
 */
@Component({
  selector: 'mj-favorites-page',
  imports: [RankList, RouterLink, SheetHandle, TranslocoDirective],
  templateUrl: './favorites.page.html',
  styleUrls: ['../../core/ui/panel.scss', '../trips/trips.page.scss'],
  host: { '[attr.data-sheet]': 'sheet.size()' },
})
export default class FavoritesPage implements MapPanel {
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly map = inject(MapHost);
  protected readonly favorites = inject(Favorites);
  private readonly run = inject(RunService);
  private readonly transloco = inject(TranslocoService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly sheet = new Sheet();

  /** ponytail: helyenként két kis csempe egyszerre; több száz kedvencnél sorba kell állítani */
  protected readonly forecasts = resource({
    params: () => {
      const manifest = this.map.manifest();
      return manifest?.points && { manifest, places: this.favorites.list() };
    },
    loader: async ({ params: { manifest, places } }) => {
      const loaded = places.map(
        async (place) => [favoriteKey(place), await this.load(manifest, place)] as const,
      );
      return new Map(await Promise.all(loaded));
    },
  });
  /** Amíg a módosult lista újratöltődik, az előző marad, hogy a sorok ne villanjanak. */
  private readonly loaded = linkedSignal<
    ReadonlyMap<string, FavoriteForecast> | undefined,
    ReadonlyMap<string, FavoriteForecast> | undefined
  >({
    source: () => (this.forecasts.hasValue() ? this.forecasts.value() : undefined),
    computation: (forecasts, previous) => forecasts ?? previous?.value,
  });

  /** A csomag napjai; a futás napja éjfél után már tegnap, az nem kell. */
  protected readonly days = computed(() => {
    const today = localDay(Date.now());
    const pack = this.map.manifest()?.points?.packs.find((p) => p.access === 'free');
    return pack?.days.filter((day) => day >= today) ?? [];
  });
  private readonly current = computed(() => dayIndex(this.days(), this.map.day()));
  protected readonly dayName = computed(() =>
    longDay(this.days()[this.current()], this.map.lang()),
  );

  private readonly places = computed(() => {
    const manifest = this.map.manifest();
    const activity = this.map.activity();
    const forecasts = this.loaded();
    if (!manifest || !activity || !forecasts) return [];
    return this.favorites.list().flatMap((place) => {
      const id = favoriteKey(place);
      const forecast = forecasts.get(id);
      return forecast
        ? [{ ...place, id, ...favoriteDays(manifest, forecast, activity, place, this.days()) }]
        : [];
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

  private async load(
    { points, peaks }: NonNullable<ReturnType<MapHost['manifest']>>,
    place: Favorite,
  ): Promise<FavoriteForecast> {
    const pack = points?.packs.find((p) => p.access === 'free');
    const peakPack = peaks?.packs.find((p) => p.access === 'free');
    const [series, peak] = await Promise.all([
      points && pack ? this.run.pointReader.at(points, pack, place.lat, place.lon) : null,
      peaks && peakPack ? this.run.peakReader.at(peaks, peakPack, place) : null,
    ]);
    return { series, peak };
  }
}
