import { httpResource } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import type { History } from '@meteojoy/contracts';
import { RunService, SCHEMA_VERSION, checked } from '../../core/data/run.service';
import { type YearView, yearView } from './year-view';

const INDEX_STOPS = [0, 25, 50, 75, 100];
const MID_MONTH = 15;
/** Ennél keskenyebb rajzon a hónapok neve egy betű. */
const SHORT_NAMES_FROM = 480;

/**
 * Az elmúlt év a ponton: naponként egy csík, napkeltétől napnyugtáig, az index színeivel. A nappal
 * hossza adja a rajz alakját. Az adata a futásoktól független (`free/history/`), és csak akkor
 * töltődik le, amikor a grafikon a képernyőre ér; ha nincs, a grafikon kimarad.
 */
@Component({
  selector: 'mj-year-chart',
  imports: [TranslocoDirective],
  template: `
    @if (view(); as view) {
      <figure *transloco="let t; prefix: 'map.year'">
        <figcaption>{{ t('title') }}</figcaption>
        <p>
          {{
            t('summary', {
              excellent: view.excellent.toLocaleString(lang()),
              daylight: view.daylight.toLocaleString(lang()),
            })
          }}
        </p>
        <div class="plot" aria-hidden="true">
          <canvas
            #canvas
            (pointerdown)="point($event)"
            (pointermove)="point($event)"
            (pointerleave)="leave($event)"
          ></canvas>
          @for (month of months(); track month.left) {
            <span [style.left.%]="month.left" [style.top.%]="month.top">{{ month.name }}</span>
          }
        </div>
        <p class="day" aria-hidden="true">
          @if (pointed(); as day) {
            {{ t('day', day) }}
          }
        </p>
        <p class="note">{{ t('note') }}</p>
      </figure>
    }
  `,
  styles: `
    figure {
      display: grid;
      gap: var(--mj-space-1);
      margin: 0;
    }
    figcaption {
      font-size: 0.875rem;
      font-weight: 600;
    }
    p {
      margin: 0;
    }
    .note,
    span {
      color: var(--mj-text-muted);
      font-size: 0.75rem;
    }
    .plot {
      position: relative;
      block-size: clamp(6rem, 24cqi, 11rem);
      margin-block-end: var(--mj-space-6); /* a hónapok nevei a rajz alja alá lógnak */
    }
    :host {
      display: block;
      container-type: inline-size;
    }
    canvas {
      inline-size: 100%;
      block-size: 100%;
      touch-action: pan-y; /* vízszintes húzásra a napok között lépked, függőlegesre görget */
    }
    /* üresen is tartja a sor helyét, hogy rámutatáskor ne ugorjon a tartalom */
    .day {
      min-block-size: 1lh;
      font-size: 0.75rem;
      text-align: end;
    }
    span {
      position: absolute;
      pointer-events: none;
      translate: -50% 0.125rem;
    }
  `,
})
export class YearChart {
  readonly lat = input.required<number>();
  readonly lon = input.required<number>();
  readonly activity = input.required<string>();
  readonly lang = input.required<string>();

  private readonly run = inject(RunService);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly width = signal(0);
  private readonly pointedDay = signal(-1);

  private readonly history = httpResource(() => `${this.run.baseUrl}free/history/latest.json`, {
    parse: checked<History>(SCHEMA_VERSION),
  });
  /** Csak a tevékenység saját csomagja (vagy a régi, közös): egy blokk kb. 50 kB. */
  private readonly points = computed(() => {
    const points = this.history.hasValue() ? this.history.value().points : undefined;
    const pack = points?.packs.find((p) => !p.activity || p.activity === this.activity());
    return points && pack && { ...points, packs: [pack] };
  });
  private readonly series = resource({
    params: () => {
      const points = this.points();
      return points && { points, lat: this.lat(), lon: this.lon() };
    },
    loader: ({ params: { points, lat, lon } }) =>
      this.run.pointReader.at(points, points.packs[0]!, lat, lon),
  });

  protected readonly view = computed(() => {
    const series = this.series.hasValue() ? this.series.value() : null;
    const index = series?.values.get(`${this.activity()}/index`);
    const view = index && yearView(series!.pack.steps, index, this.lat(), this.lon());
    return view && view.cells.length > 0 ? view : null;
  });

  /** A rajz függőleges tartománya: az év legkorábbi napkeltéje és legkésőbbi napnyugtája. */
  private readonly hours = computed<[number, number]>(() => {
    const light = this.view()?.days.flatMap((day) => day.light ?? []) ?? [];
    return [Math.min(...light), Math.max(...light)];
  });

  /** A hónapok neve a hónap közepén, a napnyugta vonala alatt. */
  protected readonly months = computed(() => {
    const days = this.view()?.days ?? [];
    const [top, bottom] = this.hours();
    const name = new Intl.DateTimeFormat(this.lang(), {
      month: this.width() < SHORT_NAMES_FROM ? 'narrow' : 'short',
      timeZone: 'UTC',
    });
    return days.flatMap(({ date, light }, i) =>
      new Date(date).getUTCDate() === MID_MONTH
        ? {
            name: name.format(date),
            left: ((i + 0.5) / days.length) * 100,
            top: (((light?.[1] ?? 12) - top) / (bottom - top)) * 100,
          }
        : [],
    );
  });

  /** A kurzor vagy az ujj alatti nap dátuma és napi indexe. */
  protected readonly pointed = computed(() => {
    const day = this.view()?.days[this.pointedDay()];
    return (
      day && {
        day: new Intl.DateTimeFormat(this.lang(), { dateStyle: 'medium', timeZone: 'UTC' }).format(
          day.date,
        ),
        value: day.value === null ? '–' : Math.round(day.value),
      }
    );
  });

  constructor() {
    const resize = new ResizeObserver(([entry]) => this.width.set(entry!.contentRect.width));
    resize.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => resize.disconnect());
    afterRenderEffect(() => {
      const canvas = this.canvas()?.nativeElement;
      const view = this.view();
      if (canvas && view && this.width() > 0) draw(canvas, view, this.hours());
    });
  }

  protected point({ offsetX }: PointerEvent) {
    const days = this.view()?.days.length ?? 0;
    this.pointedDay.set(Math.floor((offsetX / this.width()) * days));
  }

  /** Érintésnél az ujj felemelése után is látszik a nap, különben nem lehetne elolvasni. */
  protected leave({ pointerType }: PointerEvent) {
    if (pointerType !== 'touch') this.pointedDay.set(-1);
  }
}

function draw(canvas: HTMLCanvasElement, view: YearView, [top, bottom]: [number, number]) {
  // egész képpontokra kerekítve, hogy a csíkok között ne legyen rés vagy elmosódás
  canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
  canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
  const ctx = canvas.getContext('2d')!;
  const colors = palette();
  const x = (day: number) => Math.round((day / view.days.length) * canvas.width);
  const y = (hour: number) => Math.round(((hour - top) / (bottom - top)) * canvas.height);
  for (const { day, from, to, value } of view.cells) {
    ctx.fillStyle = colors[Math.round(value)]!;
    ctx.fillRect(x(day), y(from), x(day + 1) - x(day), y(to) - y(from));
  }
}

/** Az index 0–100 színei a térkép tokenskálájából; a vászon a `var()`-t nem érti. */
function palette(): string[] {
  const root = getComputedStyle(document.documentElement);
  const ctx = new OffscreenCanvas(101, 1).getContext('2d')!;
  const gradient = ctx.createLinearGradient(0.5, 0, 100.5, 0);
  for (const stop of INDEX_STOPS) {
    gradient.addColorStop(stop / 100, root.getPropertyValue(`--mj-index-${stop}`).trim());
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 101, 1);
  const { data } = ctx.getImageData(0, 0, 101, 1);
  return Array.from({ length: 101 }, (_, i) => `rgb(${data.slice(4 * i, 4 * i + 3).join(' ')})`);
}
