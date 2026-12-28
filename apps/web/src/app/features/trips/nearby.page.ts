import { httpResource } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormField, form, max, min } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import type { MountainIndex, PlaceNearestResponse } from '@meteojoy/contracts';
import { RunService, checked } from '../../core/data/run.service';
import type { Lang } from '../../core/i18n/i18n';
import { API_URL, nearestPlaceRequest, parsePoint } from '../../core/places/places';
import { localDay } from '../../core/time/local-day';
import { SheetHandle } from '../../core/ui/sheet-handle';
import { indexColor } from '../map/legend';
import { MapHost, type MapPanel } from '../map/map-host';
import { LocateButton } from '../search/locate-button';
import { PlaceSearch } from '../search/place-search';
import { DayBand } from './day-band';
import { type NearbyRange, rangesAround, rankOn } from './nearby';
import { addRankMarkers } from './rank-markers';
import { Sheet } from './sheet';
import { TripTabs } from './trip-tabs';

/** A szerződés verziója (`MOUNTAINS_SCHEMA_VERSION`); a Zod nem kerül a csomagba. */
const MOUNTAINS_VERSION = 1;
const DEFAULT_KM = 150;
const MIN_KM = 50;
const MAX_KM = 300;

interface Origin {
  lat: number;
  lon: number;
  name?: string;
}

/** A kiválasztott kiindulópont: a panel újranyitásakor és a fülek között megmarad. */
const chosen = signal<Origin | undefined>(undefined);

/**
 * „Hova menjek?”, a közeli fül: a kiindulópont körüli hegyvidékek a kiválasztott napi index
 * szerint rangsorolva. A nap közös a térképével. Állapota az URL-ben: `/nearby?o=lat,lon&r=km`.
 */
@Component({
  selector: 'mj-nearby-page',
  imports: [
    DayBand,
    FormField,
    LocateButton,
    PlaceSearch,
    RouterLink,
    SheetHandle,
    TranslocoDirective,
    TripTabs,
  ],
  templateUrl: './nearby.page.html',
  styleUrls: [
    '../../core/ui/panel.scss',
    '../../core/ui/form.scss',
    './trips.page.scss',
    './nearby.page.scss',
  ],
  host: { '[attr.data-sheet]': 'sheet.size()' },
})
export default class NearbyPage implements MapPanel {
  // URL-paraméterek: csak a kezdőállapotot adják
  /** Kiindulópont: `lat,lon`. */
  readonly o = input<string>();
  /** Távolság, km. */
  readonly r = input<string>();

  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly map = inject(MapHost);
  private readonly run = inject(RunService);
  private readonly transloco = inject(TranslocoService);
  private readonly apiUrl = inject(API_URL);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly sheet = new Sheet();
  protected readonly indexColor = indexColor;

  protected readonly file = computed(() =>
    this.map.manifest()?.mountains?.find((f) => f.activity === this.map.activity()),
  );
  protected readonly index = httpResource(
    () => {
      const file = this.file();
      return file && `${this.run.baseUrl}${file.path}`;
    },
    { parse: checked<MountainIndex>(MOUNTAINS_VERSION) },
  );
  private readonly data = computed(() => (this.index.hasValue() ? this.index.value() : undefined));

  private readonly mapReady = computed(() => !!this.map.mapCenter());
  /** Kezdetben az URL-ből, a korábbi választásból, a térkép pontjából, végül a térkép közepéből. */
  protected readonly origin = linkedSignal<Origin | undefined>(() => {
    if (!this.mapReady()) return undefined;
    return untracked(() => {
      const point = this.map.point();
      const center = this.map.mapCenter()!;
      return (
        parsePoint(this.o()) ??
        chosen() ??
        (point
          ? { lat: point.lat, lon: point.lon, name: point.name ?? point.near }
          : { lat: round2(center.lat), lon: round2(center.lon) })
      );
    });
  });
  private readonly nearest = httpResource<PlaceNearestResponse>(() => {
    const origin = this.origin();
    return origin && !origin.name
      ? nearestPlaceRequest(this.apiUrl, origin, this.map.lang())
      : undefined;
  });
  /** A kiindulópont a mezőben: a neve, a legközelebbi település, vagy hiba esetén a koordináta. */
  protected readonly originName = computed(() => {
    const origin = this.origin();
    if (!origin || this.nearest.isLoading()) return '';
    const place = this.nearest.hasValue() ? this.nearest.value().place : undefined;
    return origin.name ?? place?.name ?? `${origin.lat}, ${origin.lon}`;
  });

  protected readonly query = linkedSignal(() => {
    const km = Number(untracked(this.r));
    return { radius: km >= MIN_KM && km <= MAX_KM ? km : DEFAULT_KM };
  });
  protected readonly form = form(this.query, (p) => {
    min(p.radius, MIN_KM);
    max(p.radius, MAX_KM);
  });

  /** A már elmúlt napok nem kellenek: a futás napja éjfél után már tegnap. */
  private readonly past = computed(() => {
    const today = localDay(Date.now());
    return this.data()?.days.filter((day) => day < today).length ?? 0;
  });
  protected readonly days = computed(() => this.data()?.days.slice(this.past()) ?? []);
  /** A térkép napjának sorszáma; ha arra nincs adat (Premium nap), az első nap. */
  protected readonly current = computed(() =>
    Math.max(this.days().indexOf(this.map.day() ?? ''), 0),
  );
  protected readonly labels = computed(() => {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(this.map.lang(), { ...options, timeZone: 'UTC' });
    const [weekday, number, full] = [
      format({ weekday: 'short' }),
      format({ day: 'numeric' }),
      format({ weekday: 'long', month: 'long', day: 'numeric' }),
    ];
    return this.days().map((day) => {
      const date = new Date(day);
      return {
        day,
        weekday: weekday.format(date),
        number: number.format(date),
        full: full.format(date),
      };
    });
  });

  /** A körzet hegyvidékei; naptól független, így napváltáskor a térkép nem mozdul el. */
  private readonly ranges = computed(() => {
    const data = this.data();
    const origin = this.origin();
    if (!data || !origin || !this.days().length) return [];
    return rangesAround(data, origin, this.query().radius, this.past());
  });
  protected readonly ranked = computed(() => rankOn(this.ranges(), this.current()));

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
    // az URL-t a térképoldal írja; bezáráskor a panel paraméterei eltűnnek
    effect(() => {
      const origin = this.origin();
      if (!origin) return;
      this.map.setParams({ o: `${origin.lat},${origin.lon}`, r: String(this.query().radius) });
    });
    inject(DestroyRef).onDestroy(() => this.map.setParams({ o: undefined, r: undefined }));

    effect((onCleanup) => {
      const map = this.map.mapInstance();
      const lang = this.map.lang();
      const places = this.ranked().map((range, i) => ({
        lat: range.lat,
        lon: range.lon,
        score: range.index[this.current()] ?? 0,
        label: this.transloco.translate('trips.marker', {
          rank: i + 1,
          place: range.name[lang as Lang],
        }),
        pick: () => this.show(range),
      }));
      if (map) onCleanup(addRankMarkers(map, places));
    });

    // új körzetnél a kiindulópont és a hegyvidékek a térkép szabad részébe kerülnek
    const injector = inject(Injector);
    effect(() => {
      const ranges = this.ranges();
      const origin = untracked(this.origin);
      if (!origin || !ranges.length || !this.map.mapInstance()) return;
      afterNextRender(() => this.map.fit([origin, ...ranges]), { injector });
    });
  }

  protected start(place: Origin): void {
    const origin = { lat: round2(place.lat), lon: round2(place.lon), name: place.name };
    chosen.set(origin);
    this.origin.set(origin);
  }

  /** A hegyvidék legjobb pontja a kiválasztott napon; mobilon a lap félreáll. */
  protected show(range: NearbyRange): void {
    const [lat, lon] = range.best[this.current()] ?? [range.lat, range.lon];
    this.map.show({ lat, lon }, this.days()[this.current()]);
    if (!this.map.desktop()) this.sheet.size.set('peek');
  }

  protected name(range: NearbyRange): string {
    return range.name[this.map.lang() as Lang];
  }
}

const round2 = (x: number) => Math.round(x * 100) / 100;
