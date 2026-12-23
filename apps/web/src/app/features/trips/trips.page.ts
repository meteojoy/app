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
import { FormField, form, max, min, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import type { AirportIndex, RouteNetwork, TripCategory } from '@meteojoy/contracts';
import { Marker } from 'maplibre-gl';
import { RunService, checked } from '../../core/data/run.service';
import { indexColor } from '../map/legend';
import { MapHost, type MapPanel } from '../map/map-host';
import { type Trip, rankTrips } from './rank';
import { TripCard } from './trip-card';

/** A szerződésverziók (`ROUTES_SCHEMA_VERSION`, `TRIPS_SCHEMA_VERSION`); a Zod nem kerül a csomagba. */
const ROUTES_VERSION = 1;
const TRIPS_VERSION = 1;
/** Ennyi célpont látszik az ingyenes csomagban; a teljes lista a Premiumé. */
const FREE_RESULTS = 3;
const DEFAULT_NIGHTS = 3;
/** A programcímkék (`TripCategory`) a szűrő sorrendjében. */
const CATEGORIES = [
  'hiking',
  'cycling',
  'beach',
  'sightseeing',
  'sailing',
  'surf',
] as const satisfies readonly TripCategory[];
/**
 * A szűrőchipek hozzáférése. ponytail: most mindenkié; ha Premium lesz, itt kell átírni, és ide
 * jön a jogosultság-ellenőrzés (a fiókokkal).
 */
const FILTER_ACCESS: 'free' | 'premium' = 'free';
/** A csúszka felső határa, amíg a napok nem töltődtek be (a böngésző ehhez vágja az értéket). */
const MAX_NIGHTS = 14;
const SHEETS = ['peek', 'half', 'full'] as const;
type Sheet = (typeof SHEETS)[number];
const SWIPE_PX = 24; // ennél nagyobb függőleges húzás lapméret-váltás, nem koppintás
const DAY_MS = 86_400_000;

/**
 * Utazástervező (M7): honnan, hány éjszakára; a közvetlen fapados célpontok a tartózkodás
 * előrejelzése szerint rangsorolva. A térkép fölött nyílik: asztalon bal oldali sáv, mobilon alsó
 * lap (csík, fél, teljes). Állapota az URL-ben: `/trips?from=&n=`.
 */
@Component({
  selector: 'mj-trips-page',
  imports: [FormField, RouterLink, TranslocoDirective, TripCard],
  templateUrl: './trips.page.html',
  styleUrl: './trips.page.scss',
  host: { '[attr.data-sheet]': 'sheet()' },
})
export default class TripsPage implements MapPanel {
  // URL-paraméterek: csak a kezdőállapotot adják
  readonly from = input<string>();
  readonly n = input<string>();
  /** Szűrőcímke. */
  readonly t = input<string>();

  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly map = inject(MapHost);
  private readonly run = inject(RunService);
  private readonly transloco = inject(TranslocoService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly network = httpResource(() => `${this.run.baseUrl}free/trips/routes.json`, {
    parse: checked<RouteNetwork>(ROUTES_VERSION),
  });
  protected readonly file = computed(() =>
    this.map
      .manifest()
      ?.trips?.find((f) => f.activity === this.map.activity() && f.access === 'free'),
  );
  protected readonly index = httpResource(
    () => {
      const file = this.file();
      return file && `${this.run.baseUrl}${file.path}`;
    },
    { parse: checked<AirportIndex>(TRIPS_VERSION) },
  );
  private readonly net = computed(() =>
    this.network.hasValue() ? this.network.value() : undefined,
  );
  private readonly days = computed(() => (this.index.hasValue() ? this.index.value() : undefined));

  /** A kiinduló repterek: elöl azok, ahonnan a menetrend is ismert, utánuk a többi, városnév szerint. */
  protected readonly origins = computed(() => {
    const net = this.net();
    if (!net) return { main: [], all: [] };
    const collator = new Intl.Collator(this.map.lang());
    const options = Object.keys(net.routes)
      .map((code) => {
        const airport = net.airports[code];
        return { code, label: `${airport?.city || airport?.name || code} (${code})` };
      })
      .sort((a, b) => collator.compare(a.label, b.label));
    const main = new Set(mainOrigins(net));
    return {
      main: options.filter((o) => main.has(o.code)),
      all: options.filter((o) => !main.has(o.code)),
    };
  });

  /** Az űrlap modellje; az útvonalak betöltésekor áll be az URL-ből vagy a legközelebbi fő reptérre. */
  protected readonly query = linkedSignal(() => {
    const net = this.net();
    const wanted = untracked(this.from);
    const nights = Number(untracked(this.n));
    return {
      from:
        (net && wanted && net.routes[wanted] ? wanted : undefined) ??
        (net ? nearest(net, mainOrigins(net), untracked(this.map.mapCenter)) : ''),
      nights: Number.isInteger(nights) && nights >= 1 ? nights : DEFAULT_NIGHTS,
    };
  });
  /** A tartózkodás legfeljebb az előrejelzés utolsó napjáig tart. */
  protected readonly maxNights = computed(() => {
    const days = this.days()?.days.length;
    return days ? Math.max(days - 1, 1) : MAX_NIGHTS;
  });
  /** Az URL-ből jöhet több éjszaka, mint amennyit az előrejelzés lefed. */
  protected readonly nights = computed(() => Math.min(this.query().nights, this.maxNights()));
  protected readonly tripForm = form(this.query, (p) => {
    required(p.from);
    min(p.nights, 1);
    max(p.nights, () => this.maxNights());
  });

  protected readonly trips = computed(() => {
    const net = this.net();
    const index = this.days();
    const { from } = this.query();
    if (!net || !index || !from) return [];
    return rankTrips(net, index, { from, nights: this.nights(), tags: this.tags() });
  });
  protected readonly shown = computed(() => this.trips().slice(0, FREE_RESULTS));

  /** Régi, címkék nélküli útvonalfájlnál nincs kapu és szűrő (különben üres lenne a lista). */
  private readonly tagged = computed(() =>
    Object.values(this.net()?.airports ?? {}).some((a) => a.tags),
  );
  /** A tevékenység saját címkéje: a tervező csak ilyen célpontot mutat (kapu). */
  private readonly gate = computed(() => CATEGORIES.find((c) => c === this.map.activity()));
  /** A szűrő a többi programra: legfeljebb egy, hiszen egy célpontnak legfeljebb két címkéje van. */
  protected readonly filter = linkedSignal<TripCategory | undefined>(() =>
    CATEGORIES.find((c) => c === untracked(this.t)),
  );
  protected readonly chips = computed(() =>
    this.tagged() && FILTER_ACCESS === 'free' ? CATEGORIES.filter((c) => c !== this.gate()) : [],
  );
  private readonly tags = computed(() =>
    this.tagged() ? [this.gate(), this.filter()].filter((c) => c !== undefined) : [],
  );
  protected readonly airlines = computed(() => this.net()?.airlines ?? {});
  protected readonly airports = computed(() => this.net()?.airports ?? {});
  protected readonly source = computed(() => this.net()?.source);

  /** Mobilon az alsó lap mérete; asztalon nincs szerepe. */
  protected readonly sheet = signal<Sheet>('half');
  private dragFrom?: number;
  private dragged = false;

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
    // az URL-t a térképoldal írja; bezáráskor a panel paraméterei eltűnnek
    effect(() => {
      const { from, nights } = this.query();
      // az útvonalak betöltéséig az URL-beli állapot marad (abból áll be az űrlap)
      if (from) this.map.setParams({ from, n: String(nights), t: this.filter() });
    });
    inject(DestroyRef).onDestroy(() =>
      this.map.setParams({ from: undefined, n: undefined, t: undefined }),
    );

    // számozott jelölők a célpontokon, a helyezés gyűrűje az index színe
    effect((onCleanup) => {
      const map = this.map.mapInstance();
      const airports = this.airports();
      const trips = this.shown();
      this.map.lang(); // nyelvváltáskor új felirat
      if (!map) return;
      const markers = trips.map((trip, i) => {
        const airport = airports[trip.to]!;
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'mj-trip-marker';
        element.textContent = String(i + 1);
        element.style.setProperty('--ring', indexColor(trip.score));
        element.setAttribute(
          'aria-label',
          this.transloco.translate('trips.marker', {
            rank: i + 1,
            city: airport.city || airport.name,
          }),
        );
        element.addEventListener('click', (event) => {
          event.stopPropagation(); // a térkép saját kattintása ne válasszon pontot alatta
          this.showTrip(trip);
        });
        return new Marker({ element }).setLngLat([airport.lon, airport.lat]).addTo(map);
      });
      onCleanup(() => markers.forEach((m) => m.remove()));
    });

    // új eredménynél a kiinduló reptér és a célpontok a térkép szabad részébe kerülnek
    const injector = inject(Injector);
    effect(() => {
      const airports = this.airports();
      const codes = [this.query().from, ...this.shown().map((t) => t.to)];
      if (codes.length < 2 || !this.map.mapInstance()) return;
      const points = codes.flatMap((code) => airports[code] ?? []);
      afterNextRender(() => this.map.fit(points), { injector });
    });
  }

  protected pick(tag: TripCategory): void {
    this.filter.set(this.filter() === tag ? undefined : tag);
  }

  /** A célpont legjobb pontja a tartózkodás legjobb napján; mobilon a lap félreáll. */
  protected showTrip(trip: Trip): void {
    const airport = this.airports()[trip.to];
    const [lat, lon] = trip.best ?? [airport?.lat ?? 0, airport?.lon ?? 0];
    const best = trip.days.indexOf(Math.max(...trip.days));
    const day = new Date(Date.parse(`${trip.depart}T00:00:00Z`) + best * DAY_MS);
    this.map.show({ lat, lon }, day.toISOString().slice(0, 10));
    if (!this.map.desktop()) this.sheet.set('peek');
  }

  /** A fogantyú: koppintásra a következő méret, húzásra egy lépés fel vagy le. */
  protected grab(event: PointerEvent): void {
    this.dragFrom = event.clientY;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  }

  protected release(event: PointerEvent): void {
    if (this.dragFrom === undefined) return;
    const dy = event.clientY - this.dragFrom;
    this.dragFrom = undefined;
    if (Math.abs(dy) < SWIPE_PX) return;
    this.dragged = true;
    const i = SHEETS.indexOf(this.sheet()) + (dy < 0 ? 1 : -1);
    this.sheet.set(SHEETS[Math.min(Math.max(i, 0), SHEETS.length - 1)]!);
  }

  protected cycle(): void {
    if (this.dragged) {
      this.dragged = false; // a húzás végén érkező kattintás nem lép tovább
      return;
    }
    this.sheet.set(SHEETS[(SHEETS.indexOf(this.sheet()) + 1) % SHEETS.length]!);
  }
}

/** A fő repterek: ahonnan a menetrend (a járatnapok) is ismert. */
function mainOrigins(net: RouteNetwork): string[] {
  return Object.keys(net.routes).filter((code) => net.routes[code]!.some((r) => r.days));
}

/** A térkép közepéhez legközelebbi reptér (egyenlő szögű közelítés, Európa léptékében elég). */
function nearest(
  net: RouteNetwork,
  codes: readonly string[],
  center: { lat: number; lon: number } | undefined,
): string {
  if (!center) return codes[0] ?? '';
  const scale = Math.cos((center.lat * Math.PI) / 180);
  const distance = (code: string) => {
    const a = net.airports[code];
    return a ? (a.lat - center.lat) ** 2 + ((a.lon - center.lon) * scale) ** 2 : Infinity;
  };
  return codes.reduce(
    (best, code) => (distance(code) < distance(best) ? code : best),
    codes[0] ?? '',
  );
}
