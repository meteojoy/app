import {
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChildren,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import uPlot from 'uplot';
import type { PointField } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import { clockFormat, localDayBounds } from '../../core/time/local-day';
import type { IndexLayer } from '../map/frames';

const HEIGHT = 96;
const TIME_AXIS = 28; // az alsó sáv alatt az időtengely
const VALUE_AXIS = 36; // a bal és a jobb oldali értéktengely szélessége
const PADDING = 8; // a szélső tengelyfelirat fele ennyire lóg túl a rajzon
const INDEX_STOPS = [0, 25, 50, 75, 100];

export interface Line {
  field: string;
  label: string;
  color: string;
  scale?: string;
  kind?: 'bars' | 'area';
  /** Az ENS 10–90%-os sávja alatta (`{field}/low`, `/high`), ha a pontcsomagban van. */
  band?: true;
}
/** Egy rajzolt sorozat: a vonal maga, vagy az ENS-sávjának egyik széle. */
interface Drawn {
  line: Line;
  field: string;
  edge?: 'low' | 'high';
}
interface Chart {
  id: 'index' | 'temperature' | 'wind' | 'radiation' | 'storm';
  lines: Line[];
  /** Bal és (ha van) jobb tengely: skála és legalább ekkora tartomány (az adat tágíthatja). */
  axes: { scale: string; range?: [number, number] }[];
}

/**
 * A pont idősorai összekapcsolt sávokban: index, hőmérséklet és csapadék, szél és felhőzet;
 * tudományos módban a napsugárzás és a zivatar is (konvektív energia és esély).
 */
@Component({
  selector: 'mj-meteogram',
  imports: [TranslocoDirective],
  encapsulation: ViewEncapsulation.None, // az uPlot saját CSS-e a vásznak mellé generált DOM-ra hat
  styleUrl: './meteogram.scss',
  template: `
    <figure class="mj-meteogram" *transloco="let t; prefix: 'map.meteogram'">
      <figcaption>{{ t('title') }}</figcaption>
      @if (banded()) {
        <p class="note">{{ t('band') }}</p>
      }
      @for (chart of charts(); track chart.id) {
        <div class="chart">
          <div #plot role="img" [attr.aria-label]="summary()[chart.id]"></div>
        </div>
      }
    </figure>
  `,
})
export class Meteogram {
  readonly series = input.required<PointSeries>();
  /** A manifest pontmezői (mértékegységek). */
  readonly fields = input.required<readonly PointField[]>();
  readonly activity = input.required<string>();
  readonly frame = input.required<IndexLayer>();
  readonly lang = input.required<string>();
  readonly scientific = input(false);

  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly plots = viewChildren<ElementRef<HTMLElement>>('plot');

  private readonly times = computed(() =>
    this.series().pack.steps.map((s) => Date.parse(s) / 1000),
  );
  private readonly units = computed(() => new Map(this.fields().map((f) => [f.id, f.unit])));
  private readonly unit = (field: string) => this.units().get(field) ?? '';

  protected readonly charts = computed<Chart[]>(() => {
    this.lang(); // a feliratok nyelve
    const t = (key: string) => this.transloco.translate(`map.meteogram.${key}`);
    const radiation: Chart = {
      id: 'radiation',
      lines: [{ field: 'radiation', label: t('radiation'), color: '--mj-chart-radiation' }],
      axes: [{ scale: 'y', range: [0, 400] }],
    };
    const storm: Chart = {
      id: 'storm',
      lines: [
        { field: 'cape', label: t('cape'), color: '--mj-chart-cape', kind: 'area' },
        { field: 'thunder', label: t('thunder'), color: '--mj-chart-thunder', scale: 'c' },
      ],
      axes: [
        { scale: 'y', range: [0, 500] },
        { scale: 'c', range: [0, 50] },
      ],
    };
    return [
      {
        id: 'index',
        lines: [
          { field: `${this.activity()}/index`, label: t('index'), color: 'index', band: true },
        ],
        axes: [{ scale: 'y', range: [0, 100] }],
      },
      {
        id: 'temperature',
        lines: [
          { field: 't2m', label: t('temperature'), color: '--mj-chart-temp', band: true },
          { field: 'td2m', label: t('dewpoint'), color: '--mj-chart-dew' },
          {
            field: 'precip',
            label: t('precipitation'),
            color: '--mj-chart-precip',
            scale: 'p',
            kind: 'bars',
            band: true,
          },
        ],
        axes: [{ scale: 'y' }, { scale: 'p', range: [0, 5] }],
      },
      {
        id: 'wind',
        lines: [
          {
            field: 'cloud',
            label: t('cloud'),
            color: '--mj-chart-cloud',
            scale: 'c',
            kind: 'area',
          },
          { field: 'wind10m', label: t('wind'), color: '--mj-chart-wind', band: true },
          { field: 'gust10m', label: t('gust'), color: '--mj-chart-gust' },
        ],
        axes: [
          { scale: 'y', range: [0, 40] },
          { scale: 'c', range: [0, 100] },
        ],
      },
      ...(this.scientific()
        ? [radiation, storm].filter((c) => this.series().values.has(c.lines[0]!.field))
        : []),
    ];
  });

  /** Van-e ENS-sáv a pontcsomagban (a magyarázó sorhoz). */
  protected readonly banded = computed(() =>
    [...this.series().values.keys()].some((id) => id.endsWith('/high')),
  );

  /** A vásznak szöveges megfelelője képernyőolvasónak. */
  protected readonly summary = computed(() => {
    this.lang();
    const values = this.series().values;
    const finite = (field: string) =>
      (values.get(field) ?? []).filter((v): v is number => v !== null);
    const round = (v: number) => Math.round(v);
    const index = finite(`${this.activity()}/index`);
    const temp = finite('t2m');
    const gust = finite('gust10m');
    const precip = finite('precip');
    const t = (key: string, params: Record<string, unknown>) =>
      this.transloco.translate(`map.meteogram.summary.${key}`, params);
    return {
      index: t('index', { min: round(Math.min(...index)), max: round(Math.max(...index)) }),
      temperature: t('temperature', {
        min: round(Math.min(...temp)),
        max: round(Math.max(...temp)),
        precip: Math.max(0, ...precip).toFixed(1),
      }),
      wind: t('wind', { max: round(Math.max(0, ...gust)) }),
      radiation: t('radiation', { max: round(Math.max(0, ...finite('radiation'))) }),
      storm: t('storm', {
        cape: round(Math.max(0, ...finite('cape'))),
        max: round(Math.max(0, ...finite('thunder'))),
      }),
    };
  });

  private instances: uPlot[] = [];

  constructor() {
    effect(() => {
      const elements = this.plots();
      const charts = this.charts();
      const series = this.series();
      if (elements.length !== charts.length) return; // a vásznak helye még nincs kirajzolva
      untracked(() => this.render(elements, charts, series));
    });
    // a kiválasztott kocka jelölése: újrarajzolás, nem újraépítés
    effect(() => {
      this.frame();
      this.instances.forEach((u) => u.redraw(false));
    });
    const resize = new ResizeObserver(() => this.instances.forEach((u) => this.fit(u)));
    resize.observe(this.host);
    inject(DestroyRef).onDestroy(() => {
      resize.disconnect();
      this.destroy();
    });
  }

  private render(
    elements: readonly ElementRef<HTMLElement>[],
    charts: Chart[],
    series: PointSeries,
  ) {
    this.destroy();
    const color = (token: string) => this.resolve(token);
    const muted = color('--mj-text-muted');
    const grid = color('--mj-chart-grid');
    const xs = this.times();
    const hour = clockFormat(this.lang(), { hour: 'numeric' });
    const day = new Intl.DateTimeFormat(this.lang(), { weekday: 'short', day: 'numeric' });
    // éjfélkor a nap, máskor az óra (helyi idő, mint a panel többi időpontja)
    const timeLabel = (s: number) => {
      const date = new Date(s * 1000);
      return date.getHours() === 0 ? day.format(date) : hour.format(date);
    };
    this.instances = charts.map((chart, k) => {
      const { drawn, bands } = drawOrder(chart.lines, (field) => series.values.has(field));
      const plot = elements[k]!.nativeElement;
      const last = k === charts.length - 1;
      const opts: uPlot.Options = {
        width: plotWidth(plot),
        height: HEIGHT + (last ? TIME_AXIS - PADDING : 0),
        // jobb tengely nélkül is marad a helye, hogy az időtengelyek egybeessenek
        padding: [PADDING, chart.axes[1] ? 0 : VALUE_AXIS, last ? 0 : PADDING, 0],
        cursor: { sync: { key: 'mj-meteogram' }, points: { size: 6 } },
        legend: { live: true },
        scales: Object.fromEntries([
          ['x', { time: true }],
          ...chart.axes.map((a) => [a.scale, a.range ? { range: atLeast(a.range) } : {}]),
        ]),
        axes: [
          {
            stroke: muted,
            grid: { stroke: grid, width: 1 },
            ticks: { show: false },
            show: last,
            size: TIME_AXIS,
            values: (_: uPlot, ticks: number[]) => ticks.map(timeLabel),
          },
          ...chart.axes.map((a, i) => ({
            scale: a.scale,
            side: i === 0 ? 3 : 1,
            stroke: muted,
            size: VALUE_AXIS,
            grid: { show: i === 0, stroke: grid, width: 1 },
            ticks: { show: false },
          })),
        ],
        series: [
          {},
          ...drawn.map(({ line: l, edge }): uPlot.Series => {
            if (edge) {
              // a sáv széle: csak a kitöltéshez kell, a jelmagyarázatból és a kurzorról rejtve
              return {
                label: `${l.label} ${edge}`,
                class: 'mj-band',
                scale: l.scale ?? 'y',
                width: 0,
                points: { show: false },
                spanGaps: false,
              };
            }
            return {
              label: l.label,
              scale: l.scale ?? 'y',
              width: l.kind === 'bars' || l.kind === 'area' ? 0 : 2,
              stroke: l.color === 'index' ? indexGradient : color(l.color),
              fill: l.kind ? withAlpha(color(l.color), l.kind === 'area' ? 0.25 : 0.8) : undefined,
              paths: l.kind === 'bars' ? uPlot.paths.bars?.({ size: [0.7, 24] }) : undefined,
              points: { show: false },
              spanGaps: false,
              value: (_: uPlot, v: number | null) =>
                v === null ? '–' : `${round1(v)} ${this.unit(l.field)}`,
            };
          }),
        ],
        bands: bands.map(([high, low]) => {
          const line = drawn[low - 1]!.line;
          const fill = line.color === 'index' ? '--mj-text-muted' : line.color;
          return { series: [high, low], fill: withAlpha(color(fill), 0.2) };
        }),
        hooks: { drawClear: [(u) => this.markFrame(u, color('--mj-text'))] },
      };
      const data = [xs, ...drawn.map((d) => series.values.get(d.field) as (number | null)[])];
      return new uPlot(opts, data as uPlot.AlignedData, plot);
    });
  }

  /** A térkép kockája: órás nézetben vonal, napi nézetben a helyi nap sávja. */
  private markFrame(u: uPlot, color: string) {
    const { time } = untracked(this.frame);
    const [start, end] = (
      time.type === 'day'
        ? localDayBounds(time.date)
        : [Date.parse(time.valid), Date.parse(time.valid)]
    ).map((ms) => ms / 1000) as [number, number];
    const x0 = u.valToPos(start, 'x', true);
    const x1 = u.valToPos(end, 'x', true);
    const { ctx, bbox } = u;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = time.type === 'day' ? 0.07 : 0.6;
    ctx.fillRect(x0, bbox.top, Math.max(x1 - x0, devicePixelRatio), bbox.height);
    ctx.restore();
  }

  private fit(u: uPlot) {
    u.setSize({ width: plotWidth(u.root.parentElement!), height: u.height });
  }

  private destroy() {
    this.instances.forEach((u) => u.destroy());
    this.instances = [];
  }

  /** A tokenek `light-dark()` értékeket is tartalmazhatnak: a böngészővel oldatjuk fel. */
  private resolve(token: string): string {
    this.host.style.color = `var(${token})`;
    const value = getComputedStyle(this.host).color;
    this.host.style.color = '';
    return value;
  }
}

/**
 * A rajzolás sorrendje: a pontcsomagban meglévő vonalak, mindegyik előtt az ENS-sávja (ha van), hogy
 * a vonal a sáv fölé kerüljön. `bands`: a sávok uPlot-sorozatindexei (a 0. az idő), [felső, alsó].
 */
export function drawOrder(lines: readonly Line[], has: (field: string) => boolean) {
  const drawn: Drawn[] = [];
  const bands: [number, number][] = [];
  for (const line of lines.filter((l) => has(l.field))) {
    const [low, high] = [`${line.field}/low`, `${line.field}/high`];
    if (line.band && has(low) && has(high)) {
      drawn.push({ line, field: low, edge: 'low' }, { line, field: high, edge: 'high' });
      bands.push([drawn.length, drawn.length - 1]);
    }
    drawn.push({ line, field: line.field });
  }
  return { drawn, bands };
}

const plotWidth = (plot: HTMLElement) => Math.max(plot.clientWidth, 200);

/** A rögzített tartomány minimum: ha az adat kilóg, a skála vele nő. */
const atLeast =
  ([lo, hi]: [number, number]) =>
  (_: uPlot, min: number, max: number): uPlot.Range.MinMax => [
    Math.min(lo, min),
    Math.max(hi, max),
  ];

const round1 = (v: number) => Math.round(v * 10) / 10;

/** `rgb(r, g, b)` → `rgba(r, g, b, a)` (a getComputedStyle mindig így adja vissza). */
function withAlpha(rgb: string, alpha: number): string {
  return rgb.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
}

/** Az indexvonal színe az értékétől függ, ugyanazzal a skálával, mint a térkép. */
function indexGradient(u: uPlot): CanvasGradient | string {
  const root = getComputedStyle(document.documentElement);
  const color = (stop: number) => root.getPropertyValue(`--mj-index-${stop}`).trim();
  const y0 = u.valToPos(0, 'y', true);
  const y1 = u.valToPos(100, 'y', true);
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) return color(100); // jelmagyarázat, skála előtt
  const gradient = u.ctx.createLinearGradient(0, y0, 0, y1);
  INDEX_STOPS.forEach((stop) => gradient.addColorStop(stop / 100, color(stop)));
  return gradient;
}
