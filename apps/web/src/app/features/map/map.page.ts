import {
  Component,
  DestroyRef,
  type ElementRef,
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
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { Map as MapLibre, type IControl } from 'maplibre-gl';
import { RunService } from '../../core/data/run.service';
import type { Lang } from '../../core/i18n/i18n';
import { type View, blendAt, frameIndex, frameKey, framesOf } from './frames';
import { colormapCanvas, indexTileLayer } from './index-tile-layer';
import { Legend } from './legend';
import { TileCache } from './tile-cache';
import { TimeSlider } from './time-slider';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/';
/** Az alaptérkép kötelező forrásmegjelölése; a MapLibre saját vezérlője helyett az alsó panelben. */
const BASEMAP_ATTRIBUTION = [
  { name: 'OpenFreeMap', url: 'https://openfreemap.org' },
  { name: '© OpenMapTiles', url: 'https://www.openmaptiles.org/' },
  { name: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
];
const FRAME_MS = 1200; // lejátszáskor ennyi idő alatt ér át egyik kockáról a másikra

/** Teljes képernyős térkép az index-réteggel. Az állapot az URL-ben: `?a=&d=&lat=&lon=&z=`. */
@Component({
  selector: 'twom-map-page',
  imports: [TranslocoDirective, Legend, TimeSlider],
  templateUrl: './map.page.html',
  styleUrl: './map.page.scss',
})
export default class MapPage {
  // URL-paraméterek (withComponentInputBinding); csak a kezdőállapotot adják
  readonly a = input<string>();
  readonly d = input<string>();
  readonly lat = input<string>();
  readonly lon = input<string>();
  readonly z = input<string>();

  protected readonly run = inject(RunService);
  private readonly router = inject(Router);
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  protected readonly lang = toSignal(inject(TranslocoService).langChanges$, {
    initialValue: 'en',
  });

  protected readonly manifest = this.run.manifest.value;
  protected readonly activity = linkedSignal(() => {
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
      const day = frameKey(old).slice(0, 10);
      return Math.max(
        frames.findIndex((f) => frameKey(f).startsWith(day)),
        0,
      );
    },
  });
  protected readonly playing = signal(false);
  protected readonly basemapAttribution = BASEMAP_ATTRIBUTION;

  protected readonly blend = computed(() => blendAt(this.frames(), this.position()));
  protected readonly premium = computed(() => {
    const blend = this.blend();
    return !!blend && (blend.from.access === 'premium' || blend.to.access === 'premium');
  });

  protected readonly activities = computed(() =>
    (this.manifest()?.activities ?? []).map((a) => ({
      id: a.id,
      name: a.name[this.lang() as Lang],
    })),
  );
  protected readonly activityName = computed(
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
        : new Intl.DateTimeFormat(this.lang(), {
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
    const hours = Math.round((Date.parse(published) - Date.now()) / 3_600_000);
    return new Intl.RelativeTimeFormat(this.lang(), { numeric: 'auto' }).format(hours, 'hour');
  });

  private readonly map = signal<MapLibre | undefined>(undefined);
  private readonly overlay = signal<MapboxOverlay | undefined>(undefined);
  private readonly beforeId = signal<string | undefined>(undefined);
  private readonly center = signal<{ lat: number; lon: number; z: number } | undefined>(undefined);
  private readonly tileLoads = signal(0);
  private readonly cache = new TileCache(this.run.baseUrl);
  private readonly shown = new Map<string, [ImageBitmap | null, ImageBitmap | null]>();
  private colormap?: HTMLCanvasElement;

  constructor() {
    afterNextRender(() => this.createMap());
    inject(DestroyRef).onDestroy(() => this.map()?.remove());

    effect(() => this.renderLayers());
    effect(() => this.syncUrl());
    effect((onCleanup) => {
      if (!this.playing()) return;
      const id = this.animate();
      onCleanup(() => cancelAnimationFrame(id()));
    });
  }

  protected setView(view: View): void {
    this.playing.set(false);
    this.view.set(view);
  }

  protected setActivity(event: Event): void {
    this.activity.set((event.target as HTMLSelectElement).value);
  }

  private createMap(): void {
    const root = getComputedStyle(document.documentElement);
    this.colormap = colormapCanvas(
      [0, 25, 50, 75, 100].map((v) => root.getPropertyValue(`--twom-index-${v}`).trim()),
    );
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    const number = (value: string | undefined, fallback: number) =>
      value !== undefined && Number.isFinite(Number(value)) ? Number(value) : fallback;
    const map = new MapLibre({
      container: this.mapElement().nativeElement,
      style: STYLE_URL + (dark ? 'dark' : 'positron'),
      center: [number(this.lon(), 15), number(this.lat(), 47.5)],
      zoom: number(this.z(), 4),
      maxPitch: 0,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.touchZoomRotate.disableRotation();
    const overlay = new MapboxOverlay({ interleaved: true, layers: [] });
    map.addControl(overlay as unknown as IControl);
    map.once('load', () =>
      this.beforeId.set(map.getStyle().layers.find((l) => l.type === 'symbol')?.id),
    );
    const updateCenter = () => {
      const { lat, lng } = map.getCenter();
      this.center.set({ lat, lon: lng, z: map.getZoom() });
    };
    map.on('moveend', updateCenter);
    updateCenter();
    this.map.set(map);
    this.overlay.set(overlay);
  }

  private renderLayers(): void {
    const overlay = this.overlay();
    const manifest = this.manifest();
    const blend = this.blend();
    const beforeId = this.beforeId();
    const loaded = this.tileLoads();
    if (!overlay || !manifest || !blend || !this.colormap || !beforeId) return;
    const frames = this.frames();
    const layers = this.premium()
      ? []
      : [
          indexTileLayer({
            tiles: manifest.tiles,
            blend,
            prefetch: frames[Math.min(frames.indexOf(blend.to) + 1, frames.length - 1)],
            cache: this.cache,
            colormap: this.colormap,
            shown: this.shown,
            loaded,
            beforeId,
            onTileLoad: () => this.tileLoads.update((n) => n + 1),
          }),
        ];
    overlay.setProps({ layers });
    this.map()?.triggerRepaint();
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

  private syncUrl(): void {
    const frame = this.frames()[Math.round(this.position())];
    const center = this.center();
    if (!frame || !center) return; // amíg a manifest vagy a térkép nincs kész, az URL marad
    const queryParams = {
      a: this.activity(),
      d: frameKey(frame),
      lat: center.lat.toFixed(3),
      lon: center.lon.toFixed(3),
      z: center.z.toFixed(1),
    };
    void untracked(() => this.router.navigate([], { queryParams, replaceUrl: true }));
  }
}
