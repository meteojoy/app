import { httpResource } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  type Resource,
  afterNextRender,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LngLatBounds, Map as MapLibre, Marker, Popup, type IControl } from 'maplibre-gl';
import type { PointSeries } from '../../core/data/points';
import { RunService, SCHEMA_VERSION, checked } from '../../core/data/run.service';
import { API_URL, nearestPlaceRequest, parsePoint } from '../../core/places/places';
import { rememberView } from '../../core/pwa/pwa';
import { type Lang, browserLang } from '../../core/i18n/i18n';
import { type LatLon, PointPanel } from '../point/point-panel';
import { PointSummary } from '../point/point-summary';
import type { Layer, Manifest, PlaceNearestResponse } from '@meteojoy/contracts';
import { LocateButton } from '../search/locate-button';
import { PlaceSearch } from '../search/place-search';
import { addWaterAbove, brightenLabels, localizeLabels, topLabels } from './basemap';
import { DayStrip } from './day-strip';
import { Clock } from '../../core/time/clock';
import { clockFormat, localDay } from '../../core/time/local-day';
import { MapHost, type MapPanel } from './map-host';
import {
  type IndexLayer,
  type ReplacementLayer,
  type View,
  blendAt,
  changeOf,
  firstOfDay,
  frameDay,
  frameIndex,
  frameKey,
  framesOf,
  predictabilityOf,
  rawOf,
  warningOf,
} from './frames';
import { cssColor, cssRgb } from './css-color';
import { emptyTile } from './data-tile';
import { colormapCanvas, indexTileLayer } from './index-tile-layer';
import { LayerSelector } from './layer-selector';
import { Legend } from './legend';
import { MAP_LAYERS, defaultVisibleLayers } from './map-layers';
import { addNightLayer, showNight } from './night';
import { PEAKS_LAYER, addPeaksLayer, peakAt, peakLabel } from './peaks';
import { RasterIndexFallback } from './raster-fallback';
import { type Bounds, DETAIL_SHARE, contains, viewShare } from './region';
import {
  REPLACEMENTS,
  type Replacement,
  SCALES,
  type Scale,
  domainOf,
  isRaw,
  positionsOf,
  tokensOf,
} from './scales';
import { modelNames } from './sources';
import { SunPath } from './sun-path';
import { stripeTileLayer } from './stripe-tile-layer';
import { THUNDER_DOMAIN, WARNING_DOMAIN } from './thunder';
import { TileCache } from './tile-cache';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/';
/**
 * Az alaptérkép neveinek a térkép sarkában kell állniuk (OpenMapTiles- és OSM-feltétel); a MapLibre
 * saját vezérlője helyett az alsó sorban. A teljes forráslista a feltételek paneljében van.
 */
const BASEMAP_ATTRIBUTION = [
  { name: '© OpenMapTiles', url: 'https://www.openmaptiles.org/' },
  { name: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
];
/** Tervezett tevékenységek: a chipsorban „hamarosan” jelöléssel, amíg nincs adatuk. */
const PLANNED_ACTIVITIES = ['cycling', 'beach', 'sightseeing', 'sailing'];
const SEARCH_ZOOM = 8; // a keresési találatra legalább eddig közelít
const AREA_ZOOM = 7; // egy célpont körzetére (kb. 100 km) ennyire közelít
const REVEAL_MARGIN = 24; // ennyire a szabad rész szélétől már takartnak számít a pont
const FRAME_MS = 1200; // lejátszáskor ennyi idő alatt ér át egyik kockáról a másikra

/**
 * Teljes képernyős térkép az index-réteggel. Az állapot az URL-ben: `?a=&d=&lat=&lon=&z=&p=&m=&lang=`.
 * A gyerek-útvonalak (pl. `/trips`) panelként nyílnak fölötte, a térkép nem épül újra.
 */
@Component({
  selector: 'mj-map-page',
  providers: [{ provide: MapHost, useExisting: forwardRef(() => MapPage) }],
  imports: [
    RouterLink,
    RouterOutlet,
    TranslocoDirective,
    PlaceSearch,
    DayStrip,
    LayerSelector,
    Legend,
    LocateButton,
    PointPanel,
    PointSummary,
    SunPath,
  ],
  templateUrl: './map.page.html',
  styleUrl: './map.page.scss',
})
export default class MapPage implements MapHost {
  // URL-paraméterek (withComponentInputBinding); csak a kezdőállapotot adják
  readonly a = input<string>();
  readonly d = input<string>();
  readonly lat = input<string>();
  readonly lon = input<string>();
  readonly z = input<string>();
  /** A kiválasztott pont: `lat,lon`. */
  readonly p = input<string>();
  /** Nézetmód: `sci` a tudományos, máskor az egyszerű. */
  readonly m = input<string>();

  protected readonly run = inject(RunService);
  private readonly clock = inject(Clock);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly dock = viewChild<ElementRef<HTMLElement>>('dock');
  private readonly toolbar = viewChild<ElementRef<HTMLElement>>('toolbar');
  private readonly summary = viewChild<string, ElementRef<HTMLElement>>('summary', {
    read: ElementRef,
  });
  private readonly details = viewChild<string, ElementRef<HTMLElement>>('details', {
    read: ElementRef,
  });
  readonly lang = toSignal(inject(TranslocoService).langChanges$, {
    initialValue: 'en',
  });

  readonly manifest = this.run.manifest;
  readonly activity = linkedSignal(() => {
    const ids = this.manifest()?.activities.map((a) => a.id) ?? [];
    const wanted = untracked(this.a);
    return wanted && ids.includes(wanted) ? wanted : ids[0];
  });
  protected readonly view = linkedSignal<View>(() => (this.d()?.includes('T') ? 'hour' : 'day'));

  protected readonly frames = computed(() => {
    const manifest = this.manifest();
    const activity = this.activity();
    return manifest && activity ? framesOf(manifest, activity, this.view()) : [];
  });

  /** Folytonos pozíció a kockák között. Nézet- vagy tevékenységváltáskor ugyanannál a napnál marad. */
  protected readonly position = linkedSignal<ReturnType<typeof this.frames>, number>({
    source: this.frames,
    computation: (frames, previous) => {
      const old = previous && previous.source[Math.round(previous.value)];
      if (!old) return frameIndex(frames, untracked(this.d));
      // új futásnál az óra is marad
      const same = frames.findIndex(
        (f) => f.activity === old.activity && frameKey(f) === frameKey(old),
      );
      if (same >= 0) return same;
      return firstOfDay(frames, frameDay(old));
    },
  });
  protected readonly playing = signal(false);
  /** A pontpanel helye; csak a kezdőértéke jön az URL-ből. */
  protected readonly selected = linkedSignal<LatLon | null>(() => parsePoint(untracked(this.p)));
  private readonly hasPoint = computed(() => !!this.selected());
  /** A részletes pontpanel (meteogram, „miért”); új pont kiválasztásakor nyitva marad. */
  protected readonly expanded = linkedSignal<boolean, boolean>({
    source: this.hasPoint,
    // a megosztott tudományos nézet a részleteknél nyílik
    computation: (point, previous) => !previous && point && untracked(this.scientific),
  });
  /** Tudományos mód; csak az URL-ben van, a böngésző nem tárolja. */
  protected readonly scientific = linkedSignal(() => untracked(this.m) === 'sci');
  /** Mobilon a részletek lapja teljes magas; bezáráskor visszaáll. */
  protected readonly tall = linkedSignal({ source: this.expanded, computation: () => false });
  private readonly apiUrl = inject(API_URL);
  /** A név nélküli pont (kattintás, URL, saját helyzet) települése; hiba esetén a koordináta marad. */
  private readonly nearest = httpResource<PlaceNearestResponse>(() => {
    const point = this.selected();
    return point && !point.name ? nearestPlaceRequest(this.apiUrl, point, this.lang()) : undefined;
  });
  /** A kiválasztott pont a kiírt nevével. */
  readonly point = computed<LatLon | null>(() => {
    const point = this.selected();
    const found = this.nearest.hasValue() ? this.nearest.value() : undefined;
    if (!point || point.name || !found?.place) return point;
    return { ...point, [found.within ? 'name' : 'near']: found.place.name };
  });
  /** Asztalon a pont buborékja a térképen lebeg, mobilon az alsó dokkban van. */
  /** Ugyanaz a feltétel, mint a stílusokban a `$desktop` (styles/_breakpoints.scss). */
  readonly desktop = mediaQuery('(min-width: 48rem) and (min-height: 30rem)');
  /** Nincs internetkapcsolat: csak a már letöltött részek látszanak. */
  protected readonly offline = offlineSignal();
  protected readonly frame = computed(() => this.frames()[Math.round(this.position())]);
  protected readonly dayFrames = computed(() => {
    const manifest = this.manifest();
    const activity = this.activity();
    return manifest && activity ? framesOf(manifest, activity, 'day') : [];
  });
  readonly day = computed(() => {
    const frame = this.frame();
    return frame && frameDay(frame);
  });
  /** Órás nézetben a csúszka folytonos időpontja (a napjárás-jelző napja lejátszáskor siklik). */
  protected readonly sliderTime = computed(() => {
    const frames = this.frames();
    const position = this.position();
    const from = frames[Math.floor(position)]?.time;
    const to = frames[Math.ceil(position)]?.time;
    if (from?.type !== 'hour' || to?.type !== 'hour') return null;
    const start = Date.parse(from.valid);
    return new Date(start + (Date.parse(to.valid) - start) * (position % 1));
  });
  /** A napjárás-jelző helye és napja: a térkép közepe, a csúszka helyi napja. */
  protected readonly sunPlace = computed(() => {
    const center = this.center();
    const time = this.sliderTime();
    const day = time ? localDay(time.getTime()) : this.day();
    return center && day ? { day, lat: center.lat, lon: center.lon } : null;
  });

  /** A naptár és a pontpanel pontja: a kiválasztott pont, különben a térkép közepe (0,01°-ra). */
  private readonly target = computed<LatLon | undefined>(
    () => {
      const center = this.center();
      return (
        this.selected() ??
        (center && {
          lat: Math.round(center.lat * 100) / 100,
          lon: Math.round(center.lon * 100) / 100,
        })
      );
    },
    { equal: (a, b) => a?.lat === b?.lat && a?.lon === b?.lon },
  );
  /**
   * A futás részletes régiója (Alpok, ICON-CH2). A WebGL2 nélküli tartalék nem tudja kivágni a
   * helyét a normál rétegből, ezért ott nem választható.
   * ponytail: egy régió van; ha több lesz, a nézetbe eső kell, nem az első
   */
  private readonly region = computed(() =>
    this.overlay() ? this.manifest()?.regions?.[0] : undefined,
  );
  /** A régió, ha a nézet eléggé odamozdult: ilyenkor a térkép felajánlja a részletes réteget. */
  protected readonly offered = computed(() => {
    const region = this.region();
    const view = this.viewBounds();
    return region && view && viewShare(view, region.bounds) >= DETAIL_SHARE ? region : undefined;
  });
  /** A régió manifestje; csak akkor töltjük le, ha a réteg be van kapcsolva. */
  private readonly detailManifest = httpResource(
    () => {
      const region = this.region();
      return region && this.visibleLayers().has('detail')
        ? `${this.run.baseUrl}${region.manifest}`
        : undefined;
    },
    { parse: checked<Manifest>(SCHEMA_VERSION) },
  );
  /** A bekapcsolt és betöltött régió; a kockái, napjai és mezői a normál futáséival azonosak. */
  private readonly detail = computed(() => {
    const bounds = this.region()?.bounds;
    const manifest = this.detailManifest.hasValue() ? this.detailManifest.value() : undefined;
    const activity = this.activity();
    if (!bounds || !manifest || !activity) return undefined;
    const frames = framesOf(manifest, activity, this.view());
    return {
      bounds,
      manifest,
      frames: new Map(frames.map((f) => [frameKey(f), f])),
      predictability: predictabilityOf(manifest, activity),
    };
  });

  private readonly pointSeries = {
    free: this.pointResource('free'),
    premium: this.pointResource('premium'),
  };
  private readonly peakSeries = {
    free: this.peakResource('free'),
    premium: this.peakResource('premium'),
  };
  /**
   * A csomag, amelyikben a térkép kockája van. A két csomag külön marad, mert más a lépésük (a
   * 6. naptól 6 órás), és 15 nap grafikonja nem férne el a panelen. Zárt napon az ingyenes: abban a
   * nap nincs benne, ezt a nézet jelzi.
   */
  private readonly pack = computed(() =>
    this.run.unlocked() && this.frame()?.access === 'premium' ? 'premium' : 'free',
  );
  /** A pont idősorai a kocka csomagjából. */
  protected readonly series = computed(() => this.pointSeries[this.pack()]);
  /** A listás csúcs a kiválasztott pont közelében (ADR-0010), a kocka csomagjából. */
  protected readonly peak = computed(() => this.peakSeries[this.pack()]);
  /** A pont letöltött előrejelzése csomagonként; a csúcsra várunk, hogy a számok ne ugorjanak. */
  protected readonly forecasts = computed(() =>
    (['free', 'premium'] as const).flatMap((pack) => {
      const series = this.pointSeries[pack];
      const peak = this.peakSeries[pack];
      return series.hasValue() && !peak.isLoading()
        ? [{ series: series.value(), peak: (peak.hasValue() ? peak.value() : null) ?? null }]
        : [];
    }),
  );
  private readonly kept = {
    free: keepLast(this.pointSeries.free),
    premium: keepLast(this.pointSeries.premium),
  };
  /** A naptár idősorai, mindkét csomagból. */
  protected readonly stripSeries = computed(() => [this.kept.free(), this.kept.premium()]);
  protected readonly basemapAttribution = BASEMAP_ATTRIBUTION;
  protected readonly modelNames = computed(() => modelNames(this.manifest()?.attribution ?? []));
  /** A keresés a térkép közepe felé súlyoz. */
  protected readonly searchNear = computed(() => this.center() ?? { lat: 47.5, lon: 15 });
  protected readonly mapLayers = computed(() =>
    MAP_LAYERS.filter(
      ({ id, replacesIndex }) =>
        (id !== 'detail' || this.region()) &&
        (id !== 'warning' || this.warningText()) &&
        (!replacesIndex ||
          (this.overlay() &&
            this.frames().some((f) => this.replacements()[id as Replacement].has(frameKey(f))))),
    ),
  );
  protected readonly visibleLayers = signal(defaultVisibleLayers());
  /** Nincs WebGL: a térkép nem jeleníthető meg. */
  protected readonly unsupported = signal(false);

  protected readonly blend = computed(() =>
    blendAt(this.frames(), this.position(), !this.run.unlocked()),
  );
  private readonly predictability = computed(() => {
    const manifest = this.manifest();
    const activity = this.activity();
    return manifest && activity ? predictabilityOf(manifest, activity) : new Map();
  });
  /** A két kocka predictability-rétege, ha a bizonytalanság be van kapcsolva és mindkettőnek van. */
  protected readonly certainty = computed(() => {
    const blend = this.blend();
    // a WebGL2 nélküli tartalék (CPU-színezés) nem tud átlátszóságot pontonként
    if (!blend || !this.overlay() || !this.visibleLayers().has('uncertainty')) return undefined;
    const from = this.predictability().get(frameKey(blend.from));
    const to = this.predictability().get(frameKey(blend.to));
    return from && to ? { from, to } : undefined;
  });
  private readonly thunderLayers = computed(() => {
    const manifest = this.manifest();
    return manifest ? rawOf(manifest, 'thunder') : new Map<string, never>();
  });
  /** Az index helyett kapcsolható rétegek; a változásnak és a napsütésnek nincs órás kockája. */
  private readonly replacements = computed(
    (): Record<Replacement, ReadonlyMap<string, ReplacementLayer>> => {
      const manifest = this.manifest();
      const activity = this.activity();
      const raw = (variable: Parameters<typeof rawOf>[1]) =>
        manifest ? rawOf(manifest, variable) : new Map();
      return {
        change: manifest && activity ? changeOf(manifest, activity) : new Map(),
        sunshine: raw('sunshine'),
        certainty: this.predictability(),
        t2m: raw('t2m'),
        precip: raw('precip'),
        wind10m: raw('wind10m'),
        gust10m: raw('gust10m'),
        cloud: raw('cloud'),
        cape: raw('cape'),
      };
    },
  );
  /** A két kocka rétege, amelyik az index színei helyett látszik, ha be van kapcsolva ilyen. */
  protected readonly replacement = computed(() => {
    const blend = this.blend();
    // a WebGL2 nélküli tartalék csak az index skáláját ismeri
    if (!blend || !this.overlay() || this.premium()) return undefined;
    const id = REPLACEMENTS.find((l) => this.visibleLayers().has(l));
    const layers = id && this.replacements()[id];
    const from = layers?.get(frameKey(blend.from));
    const to = layers?.get(frameKey(blend.to));
    return id && from && to ? { id, blend: { from, to, mix: blend.mix } } : undefined;
  });
  /** A nyers réteg változója és mértékegysége: a buborék a pont értékét is kiírja belőle. */
  protected readonly rawShown = computed(() => {
    const shown = this.replacement();
    return shown && isRaw(shown.id)
      ? { variable: shown.id, unit: shown.blend.from.encoding.unit }
      : undefined;
  });
  private readonly warningLayers = computed(() => {
    const manifest = this.manifest();
    const activity = this.activity();
    return manifest && activity ? warningOf(manifest, activity) : new Map<string, never>();
  });
  /** A tevékenység figyelmeztetése (pl. „Jeges út lehet”), ha van ilyen. */
  protected readonly warningText = computed(
    () =>
      this.manifest()?.activities.find((a) => a.id === this.activity())?.warning?.[
        this.lang() as Lang
      ],
  );
  /** A két kocka csíkozása, ha be van kapcsolva és legalább az egyiknek van. */
  private stripesOf<L extends Layer>(id: string, layers: ReadonlyMap<string, L>) {
    const blend = this.blend();
    // a WebGL2 nélküli tartalék nem tud csíkozni
    if (!blend || !this.overlay() || !this.visibleLayers().has(id) || this.premium()) {
      return undefined;
    }
    const from = layers.get(frameKey(blend.from));
    const to = layers.get(frameKey(blend.to));
    return from || to ? { from, to } : undefined;
  }
  protected readonly thunder = computed(() => this.stripesOf('thunder', this.thunderLayers()));
  protected readonly warning = computed(() => this.stripesOf('warning', this.warningLayers()));
  /** A térkép kockája zárt Premium-nap: a csempéi nem tölthetők le. */
  protected readonly premium = computed(() => {
    const blend = this.blend();
    if (this.run.unlocked()) return false;
    return !!blend && (blend.from.access === 'premium' || blend.to.access === 'premium');
  });

  readonly activities = computed(() =>
    (this.manifest()?.activities ?? []).map((a) => ({
      id: a.id,
      name: a.name[this.lang() as Lang],
    })),
  );
  protected readonly planned = computed(() => {
    const ids = new Set(this.activities().map((a) => a.id));
    return PLANNED_ACTIVITIES.filter((id) => !ids.has(id));
  });
  readonly activityName = computed(
    () => this.activities().find((a) => a.id === this.activity())?.name ?? '',
  );

  protected readonly labels = computed(() => {
    const format =
      this.view() === 'day'
        ? new Intl.DateTimeFormat(this.lang(), {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC',
          })
        : clockFormat(this.lang(), {
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
          });
    return this.frames().map((f) =>
      format.format(new Date(f.time.type === 'day' ? f.time.date : f.time.valid)),
    );
  });

  protected readonly updatedAgo = computed(() => {
    const published = this.manifest()?.run.published_at;
    if (!published) return '';
    const hours = Math.round((Date.parse(published) - this.clock.now()) / 3_600_000);
    return new Intl.RelativeTimeFormat(this.lang(), { numeric: 'auto' }).format(hours, 'hour');
  });

  private readonly map = signal<MapLibre | undefined>(undefined);
  /** Asztalon a pont buboréka a térképen. */
  private readonly popup = new Popup({
    closeButton: false,
    closeOnClick: false,
    focusAfterOpen: false,
    maxWidth: 'none',
    className: 'mj-popup',
  });
  private readonly overlay = signal<MapboxOverlay | undefined>(undefined);
  /** Az alaptérkép első feliratrétege; `null`, ha nincs ilyen, `undefined`, amíg a stílus töltődik. */
  private readonly beforeId = signal<string | null | undefined>(undefined);
  private fallback?: RasterIndexFallback;
  private readonly center = signal<{ lat: number; lon: number; z: number } | undefined>(undefined);
  /** A látható terület: nyugat, dél, kelet, észak. */
  private readonly viewBounds = signal<Bounds | undefined>(undefined);
  readonly mapCenter = this.center.asReadonly();
  readonly mapInstance = this.map.asReadonly();
  /** A nyitott gyerek-útvonal panelje (pl. az utazástervező); mobilon az alsó dokk helyén van. */
  protected readonly panel = signal<HTMLElement | undefined>(undefined);
  /** A panel URL-paraméterei, a térkép sajátjai mellé. */
  private readonly panelParams = signal<Record<string, string | undefined>>({});
  private readonly tileLoads = signal(0);
  private readonly cache = new TileCache(this.run.urlOf);
  private readonly shown = new Map<string, readonly (ImageBitmap | null)[]>();
  private readonly shownDetail = new Map<string, readonly (ImageBitmap | null)[]>();
  private readonly shownThunder = new Map<string, readonly (ImageBitmap | null)[]>();
  private readonly shownWarning = new Map<string, readonly (ImageBitmap | null)[]>();
  private readonly shownReplacement = new Map<
    Replacement,
    Map<string, readonly (ImageBitmap | null)[]>
  >(REPLACEMENTS.map((id) => [id, new Map()]));
  private colormap?: HTMLCanvasElement;
  private readonly replacementColormaps = new Map<Scale, HTMLCanvasElement>();
  private noTile?: HTMLCanvasElement;
  private stripe: Record<'thunder' | 'warning', [number, number, number]> = {
    thunder: [1, 0, 0],
    warning: [0, 0, 1],
  };
  /** A következő igazítás ráközelít (keresési találat). */
  private flyZoom?: number;

  constructor() {
    afterNextRender(() => this.createMap());
    inject(DestroyRef).onDestroy(() => {
      this.fallback?.destroy();
      this.map()?.remove();
    });

    effect(() => this.renderLayers());
    // éjszaka: órás nézetben, ha a tevékenységhez nappal kell; a nyers időjárás sötétben is érvényes
    effect(() => {
      const map = this.map();
      const time = this.frame()?.time;
      if (this.beforeId() === undefined || !map) return;
      const daily = this.manifest()?.activities.find((a) => a.id === this.activity())?.daily;
      showNight(
        map,
        time?.type === 'hour' && daily?.hours === 'daylight' && !this.rawShown()
          ? new Date(time.valid)
          : null,
      );
    });
    effect(() => {
      const map = this.map();
      if (this.beforeId() === undefined || !map?.getLayer(PEAKS_LAYER)) return;
      const visible = this.visibleLayers().has('peaks');
      map.setLayoutProperty(PEAKS_LAYER, 'visibility', visible ? 'visible' : 'none');
      map.setLayoutProperty(PEAKS_LAYER, 'text-field', peakLabel(this.lang()));
    });
    // nyelvváltáskor az alaptérkép neveit is átírja; a csúcsréteg felirata a sajátja, fent
    effect(() => {
      const map = this.map();
      const lang = this.lang();
      if (this.beforeId() === undefined || !map) return;
      const layers = map.getStyle().layers.filter(({ id }) => id !== PEAKS_LAYER);
      localizeLabels(map, layers, lang);
    });
    effect(() => this.syncUrl());
    let marker: Marker | undefined;
    const popup = this.popup;
    effect(() => {
      const map = this.map();
      const point = this.selected();
      const summary = this.summary()?.nativeElement;
      const desktop = this.desktop();
      if (!map || !point) {
        marker?.remove();
        popup.remove();
        return;
      }
      if (desktop && summary) {
        marker?.remove(); // a buborék csúcsa jelöli a pontot
        popup.setLngLat([point.lon, point.lat]).setDOMContent(summary).addTo(map);
      } else {
        popup.remove();
        // a buborékból visszakerül a dokk elejére
        if (summary && summary.parentElement !== this.dock()?.nativeElement) {
          this.dock()?.nativeElement.prepend(summary);
        }
        marker ??= new Marker();
        marker.setLngLat([point.lon, point.lat]).addTo(map);
      }
      // a mozgatott elem elveszti a fókuszt, ezért a helyén kapja meg
      summary?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    });
    // a buborék, a részletek és a vezérlők ne takarják a pontot: a kirajzolás után igazít
    const injector = inject(Injector);
    effect(() => {
      // betöltés után: a buborék a végleges méretével takar (csúcsnál a csúcs adatával együtt)
      if (!this.selected() || !this.map()) return;
      if (this.series().isLoading() || this.peak().isLoading()) return;
      this.expanded();
      this.desktop();
      afterNextRender(() => this.reveal(), { injector });
    });
    effect((onCleanup) => {
      if (!this.playing()) return;
      const id = this.animate();
      onCleanup(() => cancelAnimationFrame(id()));
    });
  }

  /**
   * A pont idősorai egy hozzáférési szint csomagjából; a bekapcsolt régióban a régióéból, hogy a
   * buborék a térkép számát mutassa (a régió csak az ingyenes napokat fedi).
   */
  private pointResource(access: Layer['access']) {
    return resource({
      params: () => {
        if (access === 'premium' && !this.run.unlocked()) return undefined;
        const target = this.target();
        const detail = access === 'free' ? this.detail() : undefined;
        const inDetail = detail && target && contains(detail.bounds, target);
        const points = (inDetail ? detail.manifest : this.manifest())?.points;
        const pack = points?.packs.find((p) => p.access === access);
        return points && pack && target ? { points, pack, ...target } : undefined;
      },
      loader: ({ params: { points, pack, lat, lon } }) =>
        this.run.pointReader.at(points, pack, lat, lon),
    });
  }

  /**
   * A csúcs idősorai. Csúcsrétegről választva a magasság is számít; keresési találatnál és az
   * URL-ből a hely elég.
   */
  private peakResource(access: Layer['access']) {
    return resource({
      params: () => {
        if (access === 'premium' && !this.run.unlocked()) return undefined;
        const peaks = this.manifest()?.peaks;
        const pack = peaks?.packs.find((p) => p.access === access);
        const point = this.selected();
        return peaks && pack && point ? { peaks, pack, point } : undefined;
      },
      loader: ({ params: { peaks, pack, point } }) => this.run.peakReader.at(peaks, pack, point),
    });
  }

  /** Keresési találat vagy saját helyzet: a pont a buborékkal, a térkép odarepül. */
  protected goTo(place: LatLon): void {
    this.flyZoom = Math.max(this.map()?.getZoom() ?? 0, SEARCH_ZOOM);
    this.selected.set({ lat: round3(place.lat), lon: round3(place.lon), name: place.name });
  }

  /** A részletek lapja mobilon: fél → teljes, lefelé fél, majd bezárás. */
  protected resize(step: 1 | -1): void {
    if (step < 0 && !this.tall()) this.expanded.set(false);
    else this.tall.set(step > 0);
  }

  show(point: LatLon, day?: string): void {
    this.flyZoom = AREA_ZOOM;
    this.selected.set(point);
    if (day && this.dayFrames().some((f) => frameDay(f) === day)) this.pickDay(day);
  }

  fit(points: readonly { lat: number; lon: number }[]): void {
    const map = this.map();
    if (!map || !points.length) return;
    const area = this.freeArea(map);
    const margin = REVEAL_MARGIN * 2;
    const padding = {
      top: area.top + margin,
      bottom: area.height - area.bottom + margin,
      left: area.left + margin,
      right: area.width - area.right + margin,
    };
    // ha a panel szinte mindent takar (mobilon teljesen nyitva), nincs hová igazítani
    if (padding.top + padding.bottom > area.height - 80) return;
    if (padding.left + padding.right > area.width - 80) return;
    const bounds = new LngLatBounds();
    for (const p of points) bounds.extend([p.lon, p.lat]);
    map.fitBounds(bounds, { padding, maxZoom: AREA_ZOOM });
  }

  setParams(params: Record<string, string | undefined>): void {
    // összefésülve: fülváltáskor a bezárt panel törlése a nyíló panel paraméterei mellett is megmarad
    this.panelParams.update((current) => ({ ...current, ...params }));
  }

  protected panelOpened(component: Partial<MapPanel>): void {
    this.panel.set(component.host?.nativeElement);
  }

  protected toggleDetail(): void {
    this.visibleLayers.update((visible) => {
      const next = new Set(visible);
      if (!next.delete('detail')) next.add('detail');
      return next;
    });
  }

  protected setView(view: View): void {
    this.playing.set(false);
    this.view.set(view);
  }

  /** Naptárnap: a nézet első kockája azon a napon. */
  pickDay(date: string): void {
    this.playing.set(false);
    this.position.set(firstOfDay(this.frames(), date));
  }

  /**
   * A térkép szabadon látszó része (a konténer koordinátáiban): a felső sáv alatt, a dokk fölött,
   * asztalon a részletek kártyától balra és a nyitott paneltől jobbra; mobilon a panel fölött.
   */
  private freeArea(map: MapLibre) {
    const box = map.getContainer().getBoundingClientRect();
    const rect = (e: Element | null | undefined) => e?.getBoundingClientRect();
    const top = (rect(this.toolbar()?.nativeElement)?.bottom ?? box.top) - box.top;
    const panel = rect(this.panel());
    // asztalon a buborék a térképen van, a dokkban a részletek kártya mellett az idősáv a határ
    const below = this.desktop()
      ? this.dock()?.nativeElement.querySelector('.bottom')
      : this.dock()?.nativeElement.firstElementChild;
    const bottom = ((!this.desktop() && panel) || rect(below))?.top ?? box.bottom;
    const details = this.desktop() ? rect(this.details()?.nativeElement) : undefined;
    const right = (details?.left ?? box.right) - box.left;
    const left = this.desktop() && panel ? panel.right - box.left : 0;
    return { left, top, right, bottom: bottom - box.top, width: box.width, height: box.height };
  }

  /**
   * Ha a pont (asztalon a buborékával együtt) nem látszik, a térkép a szabad rész közepére viszi;
   * keresés után oda is repül.
   */
  private reveal(): void {
    const map = this.map();
    const point = this.selected();
    if (!map || !point) return;
    const area = this.freeArea(map);
    if (area.bottom <= area.top) return; // a teljes magas lap mindent takar, nincs hová igazítani
    const center = [(area.left + area.right) / 2, (area.top + area.bottom) / 2] as const;
    const offset: [number, number] = [center[0] - area.width / 2, center[1] - area.height / 2];
    const lngLat: [number, number] = [point.lon, point.lat];
    if (this.flyZoom !== undefined) {
      map.flyTo({ center: lngLat, zoom: this.flyZoom, offset });
      this.flyZoom = undefined;
      return;
    }
    const at = map.project(lngLat);
    const xs = [at.x];
    const ys = [at.y];
    // a buborék a pont fölé vagy mellé kerül, a fejléc és a vezérlők alá is benyúlhat
    if (this.desktop() && this.popup.isOpen()) {
      const box = map.getContainer().getBoundingClientRect();
      const bubble = this.popup.getElement().getBoundingClientRect();
      xs.push(bubble.left - box.left, bubble.right - box.left);
      ys.push(bubble.top - box.top, bubble.bottom - box.top);
    }
    const margin = REVEAL_MARGIN;
    const visible =
      Math.min(...xs) >= area.left + margin &&
      Math.max(...xs) <= area.right - margin &&
      Math.min(...ys) >= area.top + margin &&
      Math.max(...ys) <= area.bottom - margin;
    if (!visible) {
      // a pont és a buborék közös dobozának közepe kerül a szabad rész közepére (a magas buborék
      // így nem lóg a fejléc alá)
      const mid = [
        (Math.min(...xs) + Math.max(...xs)) / 2,
        (Math.min(...ys) + Math.max(...ys)) / 2,
      ];
      map.panBy([mid[0]! - center[0], mid[1]! - center[1]]);
    }
  }

  private createMap(): void {
    const ramp = (scale: Scale) =>
      colormapCanvas(tokensOf(scale).map(cssColor), positionsOf(scale));
    this.colormap = ramp({ ramp: 'index', stops: [0, 25, 50, 75, 100] });
    for (const id of REPLACEMENTS) {
      for (const scale of Object.values(SCALES[id])) {
        this.replacementColormaps.set(scale, ramp(scale));
      }
    }
    this.noTile = emptyTile();
    this.stripe = { thunder: cssRgb('--mj-thunder'), warning: cssRgb('--mj-warning') };
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    const number = (value: string | undefined, fallback: number) =>
      value !== undefined && Number.isFinite(Number(value)) ? Number(value) : fallback;
    let map: MapLibre;
    try {
      map = new MapLibre({
        container: this.mapElement().nativeElement,
        style: STYLE_URL + (dark ? 'dark' : 'positron'),
        center: [number(this.lon(), 15), number(this.lat(), 47.5)],
        zoom: number(this.z(), 4),
        maxPitch: 0,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      this.unsupported.set(true); // a MapLibre WebGL nélkül nem indul
      return;
    }
    map.touchZoomRotate.disableRotation();
    if (supportsWebGL2()) {
      // a deck.gl a vászonra írná a saját kurzorát; üresen a térképé marad (styles.scss)
      const overlay = new MapboxOverlay({ interleaved: true, layers: [], getCursor: () => '' });
      map.addControl(overlay as unknown as IControl);
      this.overlay.set(overlay);
    } else {
      const colors = this.colormap.getContext('2d')?.getImageData(0, 0, 256, 1).data;
      if (colors) this.fallback = new RasterIndexFallback(map, this.cache, colors);
    }
    // A `load` nem jó: az az alaptérkép csempéire vár, és ha kapcsolat nélkül mind hiányzik, sosem jön
    // meg, így a mentett előrejelzés sem látszana.
    map.once('style.load', () => {
      // az első csempék előtt, hogy a nevek ne villanjanak át angolból
      localizeLabels(map, map.getStyle().layers, untracked(this.lang));
      // az index a vízfelületek és a felirattömb alá, a fátyol és a csúcsréteg a stílus végére kerül
      const layers = map.getStyle().layers;
      const labels = topLabels(layers);
      if (dark) brightenLabels(map, labels);
      const water = addWaterAbove(map, layers, labels[0]?.id);
      addNightLayer(map);
      addPeaksLayer(map, untracked(this.lang), untracked(this.visibleLayers).has('peaks'));
      this.beforeId.set(water ?? labels[0]?.id ?? null);
    });
    const updateCenter = () => {
      const { lat, lng } = map.getCenter();
      this.center.set({ lat, lon: lng, z: map.getZoom() });
      const view = map.getBounds();
      this.viewBounds.set([view.getWest(), view.getSouth(), view.getEast(), view.getNorth()]);
    };
    map.on('moveend', updateCenter);
    // a kurzor jelzi, mit választ a kattintás: helyet (célkereszt) vagy a rétegen lévő csúcsot (kéz)
    map.on('mousemove', ({ point }) => {
      const peak = peakAt(map, point.x, point.y, untracked(this.lang));
      map.getCanvasContainer().classList.toggle('mj-over-object', !!peak);
    });
    // kerekítve, hogy az URL-ből visszaállított pont ugyanaz legyen; csúcs közelében a csúcs
    map.on('click', ({ lngLat, point }) => {
      const peak = peakAt(map, point.x, point.y, untracked(this.lang));
      const at = peak ?? { lat: lngLat.lat, lon: lngLat.lng };
      this.selected.set({ ...at, lat: round3(at.lat), lon: round3(at.lon) });
    });
    updateCenter();
    this.map.set(map);
  }

  private renderLayers(): void {
    const overlay = this.overlay();
    const manifest = this.manifest();
    const blend = this.blend();
    const beforeId = this.beforeId() ?? undefined;
    const loaded = this.tileLoads();
    if (!manifest || !blend || !this.colormap || this.beforeId() === undefined) return;
    const frames = this.frames();
    const certainty = this.certainty();
    const replacement = this.replacement();
    const scale = replacement && SCALES[replacement.id][this.view()];
    const showIndex = this.visibleLayers().has('index') && !this.premium() && !replacement;
    if (this.fallback) {
      const frame = this.frame();
      this.fallback.show(manifest.tiles, showIndex ? frame : undefined, beforeId);
      return;
    }
    if (!overlay) return;
    // a zárt Premium kocka csempéi nem tölthetők le (403), előre sem kérjük őket
    const following = frames[Math.min(frames.indexOf(blend.to) + 1, frames.length - 1)];
    const next = following?.access === 'free' || this.run.unlocked() ? following : undefined;
    const nextCertainty = certainty && next && this.predictability().get(frameKey(next));
    const thunder = this.thunder();
    const warning = this.warning();
    const onTileLoad = () => this.tileLoads.update((n) => n + 1);
    const index = { cache: this.cache, colormap: this.colormap, loaded, beforeId, onTileLoad };
    const detail = this.detailLayers();
    const stripes = {
      tiles: manifest.tiles,
      mix: blend.mix,
      cache: this.cache,
      empty: this.noTile!,
      loaded,
      beforeId,
      onTileLoad,
    };
    const layers = [
      showIndex &&
        indexTileLayer({
          ...index,
          id: 'index',
          tiles: manifest.tiles,
          blend,
          certainty,
          clip: detail && { bounds: detail.bounds, side: -1 },
          prefetch: [next?.path, nextCertainty?.path].filter((p) => p !== undefined),
          shown: this.shown,
        }),
      showIndex &&
        detail &&
        indexTileLayer({
          ...index,
          id: 'detail',
          tiles: detail.tiles,
          blend: detail.blend,
          certainty: detail.certainty,
          clip: { bounds: detail.bounds, side: 1 },
          prefetch: next ? detail.pathsOf(next) : [],
          shown: this.shownDetail,
        }),
      replacement &&
        scale &&
        indexTileLayer({
          ...index,
          ...replacement,
          tiles: manifest.tiles,
          colormap: this.replacementColormaps.get(scale)!,
          domain: domainOf(scale),
          prefetch: [next && this.replacements()[replacement.id].get(frameKey(next))?.path].filter(
            (p) => p !== undefined,
          ),
          shown: this.shownReplacement.get(replacement.id)!,
        }),
      warning &&
        stripeTileLayer({
          ...stripes,
          ...warning,
          // a tevékenység az azonosítóban: váltáskor ne a másik csempéi maradjanak kint
          id: `warning-${this.activity()}`,
          prefetch: next && this.warningLayers().get(frameKey(next)),
          domain: WARNING_DOMAIN,
          stripe: this.stripe.warning,
          slant: -1,
          shown: this.shownWarning,
        }),
      thunder &&
        stripeTileLayer({
          ...stripes,
          ...thunder,
          id: 'thunder',
          prefetch: next && this.thunderLayers().get(frameKey(next)),
          domain: THUNDER_DOMAIN,
          stripe: this.stripe.thunder,
          shown: this.shownThunder,
        }),
    ];
    overlay.setProps({ layers });
    this.map()?.triggerRepaint();
  }

  /** A régió rétegei a térkép két kockájához; `undefined`, ha valamelyik kockát nem fedi. */
  private detailLayers() {
    const detail = this.detail();
    const blend = this.blend();
    if (!detail || !blend) return undefined;
    const from = detail.frames.get(frameKey(blend.from));
    const to = detail.frames.get(frameKey(blend.to));
    if (!from || !to) return undefined;
    const uncertain = this.certainty();
    const pFrom = uncertain && detail.predictability.get(frameKey(from));
    const pTo = uncertain && detail.predictability.get(frameKey(to));
    return {
      bounds: detail.bounds,
      tiles: detail.manifest.tiles,
      blend: { from, to, mix: blend.mix },
      certainty: pFrom && pTo ? { from: pFrom, to: pTo } : undefined,
      /** Egy kocka csempéi előtöltéshez. */
      pathsOf: (frame: IndexLayer) =>
        [
          detail.frames.get(frameKey(frame))?.path,
          uncertain && detail.predictability.get(frameKey(frame))?.path,
        ].filter((p) => p !== undefined),
    };
  }

  /** Lejátszás: a pozíció folyamatosan nő, a végén megáll. */
  private animate(): () => number {
    let id = 0;
    let last = performance.now();
    const lastIndex = this.frames().length - 1;
    if (untracked(this.position) >= lastIndex) this.position.set(0);
    const step = (now: number) => {
      const next = untracked(this.position) + (now - last) / FRAME_MS;
      last = now;
      if (next >= lastIndex) {
        this.position.set(lastIndex);
        this.playing.set(false);
        return;
      }
      this.position.set(next);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => id;
  }

  /** Más navigációja fut (pl. egy panel nyílik); a sajátjaink a `replaceUrl`-ről ismerhetők fel. */
  private readonly navigating = computed(() => {
    const navigation = this.router.currentNavigation();
    return !!navigation && !(navigation.trigger === 'imperative' && navigation.extras.replaceUrl);
  });

  private syncUrl(): void {
    if (this.navigating()) return; // megszakítaná; a végén ez az effekt újra lefut
    const frame = this.frame();
    const point = this.selected();
    const center = this.center();
    if (!frame || !center) return; // amíg a manifest vagy a térkép nincs kész, az URL marad
    const queryParams = {
      a: this.activity(),
      d: frameKey(frame),
      lat: center.lat.toFixed(3),
      lon: center.lon.toFixed(3),
      z: center.z.toFixed(1),
      p: point ? `${point.lat},${point.lon}` : undefined,
      m: this.scientific() ? 'sci' : undefined,
      // csak ha nem a böngésző nyelve: így a megosztott link nem erőlteti rá másra a sajátunkat
      lang: this.lang() === browserLang() ? undefined : this.lang(),
      ...this.panelParams(),
    };
    rememberView(queryParams);
    // a nyitott gyerek-útvonal (pl. `/trips`) és a saját paraméterei maradnak
    void untracked(() =>
      this.router.navigate([], {
        relativeTo: this.route.firstChild ?? this.route,
        queryParams,
        queryParamsHandling: 'merge',
        preserveFragment: true, // a panel kérése (`#sources`) is marad
        replaceUrl: true,
      }),
    );
  }
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** Amíg az új pont töltődik, a legutóbbi idősor marad, hogy a naptár színei ne tűnjenek el. */
function keepLast(series: Resource<PointSeries | null | undefined>) {
  return linkedSignal<PointSeries | null | undefined, PointSeries | null>({
    source: () => {
      if (series.isLoading()) return undefined;
      return (series.hasValue() ? series.value() : null) ?? null;
    },
    computation: (value, previous) => (value === undefined ? (previous?.value ?? null) : value),
  });
}

/** Egy CSS-médiafeltétel jelként. */
function mediaQuery(query: string) {
  const list = matchMedia(query);
  const matches = signal(list.matches);
  list.addEventListener('change', (e) => matches.set(e.matches));
  return matches.asReadonly();
}

function offlineSignal() {
  const offline = signal(!navigator.onLine);
  for (const type of ['online', 'offline']) {
    addEventListener(type, () => offline.set(!navigator.onLine));
  }
  return offline.asReadonly();
}

function supportsWebGL2(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); // a próba-kontextus ne foglaljon helyet
  return !!gl;
}
