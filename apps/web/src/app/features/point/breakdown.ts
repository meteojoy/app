import { Component, computed, input, signal } from '@angular/core';
import type { Manifest } from '@meteojoy/contracts';
import { TranslocoDirective } from '@jsverse/transloco';
import type { PointSeries } from '../../core/data/points';
import { clockFormat, localDayBounds } from '../../core/time/local-day';
import { type IndexLayer, frameDay } from '../map/frames';
import { indexColor } from '../map/legend';
import { type LossStep, NOTABLE, breakdown, frameBreakdown, indexLosses } from './breakdown-view';

/** Két nap sávja közti rés, a nap szélességéhez képest. */
const DAY_GAP = 0.12;

/**
 * Index-boncolás (tudományos mód): a 100-ból melyik tényező hány pontot visz el a térkép kockáján,
 * és óránként az egész előrejelzésben. A sávra mutatva a számok arra az órára váltanak.
 */
@Component({
  selector: 'mj-breakdown',
  imports: [TranslocoDirective],
  template: `
    <table *transloco="let t; prefix: 'map'">
      <caption>
        <strong>{{ t('breakdown.title') }}</strong>
        <span>{{ label() }}</span>
      </caption>
      <thead>
        <tr>
          <th scope="row">{{ t('breakdown.ideal') }}</th>
          <td class="days" aria-hidden="true">
            @for (day of days(); track day.day) {
              <span [style.inset-inline-start.%]="day.x">{{ day.name }}</span>
            }
          </td>
          <td>100</td>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.id) {
          <tr>
            <th scope="row">
              {{ t(itemKey(row.id)) }}
            </th>
            <td>
              <svg
                viewBox="0 0 100 100"
                [attr.preserveAspectRatio]="'none'"
                aria-hidden="true"
                (pointerdown)="inspect($event)"
                (pointermove)="inspect($event)"
                (pointerleave)="inspected.set(null)"
              >
                <rect
                  class="frame"
                  y="0"
                  height="100"
                  [attr.x]="mark().x"
                  [attr.width]="mark().w"
                />
                <path [attr.d]="row.path" />
              </svg>
            </td>
            <td>{{ row.points === null ? '–' : signed(row.points) }}</td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">{{ t('breakdown.index') }}</th>
          <td>
            <svg
              viewBox="0 0 100 100"
              [attr.preserveAspectRatio]="'none'"
              aria-hidden="true"
              (pointerdown)="inspect($event)"
              (pointermove)="inspect($event)"
              (pointerleave)="inspected.set(null)"
            >
              <rect class="frame" y="0" height="100" [attr.x]="mark().x" [attr.width]="mark().w" />
              @for (bar of bars(); track bar.step.k) {
                <rect
                  [attr.x]="bar.x"
                  [attr.width]="bar.w"
                  [attr.y]="100 - bar.step.index"
                  [attr.height]="bar.step.index"
                  [style.fill]="color(bar.step.index)"
                />
              }
            </svg>
          </td>
          <td>{{ shown() ? round(shown()!.value) : '–' }}</td>
        </tr>
      </tfoot>
    </table>
    <ng-container *transloco="let t; prefix: 'map'">
      <p>
        @if (worst(); as worst) {
          {{ t('breakdown.worst') }}
          <strong>{{ t(itemKey(worst.id)) }}</strong>
          ({{ worst.detail }})
        } @else {
          {{ shown() ? t('point.reason.none') : t('point.nightNote') }}
        }
      </p>
      <p class="note">{{ t('breakdown.note') }}</p>
    </ng-container>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--mj-space-2);
      padding: var(--mj-space-2);
      border-radius: var(--mj-radius-s);
      background: var(--mj-surface-raised);
      font: var(--mj-font-small);
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    caption {
      text-align: start;
    }
    caption span {
      margin-inline-start: var(--mj-space-2);
    }
    caption span,
    .days,
    .note {
      color: var(--mj-text-muted);
    }
    p {
      margin: 0;
    }
    .note {
      font-size: 0.75rem;
    }
    tr {
      border-block-end: 1px solid var(--mj-chart-grid);
    }
    tfoot tr {
      border: 0;
      font-weight: 600;
    }
    th,
    td {
      padding: 0;
      font-weight: inherit;
      text-align: start;
      white-space: nowrap;
    }
    th {
      padding-inline-end: var(--mj-space-2);
    }
    td:nth-child(2) {
      inline-size: 100%;
    }
    td:last-child {
      min-inline-size: 4ch;
      text-align: end;
      font-family: var(--mj-font-family-mono);
    }
    .days {
      position: relative;
      font: var(--mj-font-label);
    }
    .days span {
      position: absolute;
      inset-block-start: 50%;
      transform: translate(-50%, -50%);
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: var(--mj-space-8);
      cursor: crosshair;
      touch-action: pan-y; /* vízszintesen az órák között, függőlegesen a panel görget */
    }
    path {
      fill: var(--mj-text-muted);
    }
    .frame {
      fill: var(--mj-text);
      opacity: 0.1;
    }
  `,
})
export class IndexBreakdown {
  readonly manifest = input.required<Manifest>();
  readonly series = input.required<PointSeries>();
  readonly activity = input.required<string>();
  readonly frame = input.required<IndexLayer>();
  readonly point = input.required<{ lat: number; lon: number }>();
  readonly lang = input.required<string>();

  /** A sávon mutatott lépés; `null`: a térkép kockája. */
  protected readonly inspected = signal<LossStep | null>(null);

  private readonly losses = computed(() =>
    indexLosses(this.manifest(), this.series(), this.activity(), this.point()),
  );
  protected readonly shown = computed(() => {
    const step = this.inspected();
    return step
      ? breakdown([step], step.index)
      : frameBreakdown(this.losses(), this.series(), this.frame(), this.activity());
  });

  /**
   * Az órák oszlopai százalékban. Minden nap egyforma széles sáv, benne csak a számító órák (ugyanaz
   * az óra minden nap ugyanott): így telefonon sem az üres éjszakák viszik el a helyet.
   */
  protected readonly bars = computed(() => {
    const { days, steps } = this.series().pack;
    const times = steps.map((s) => Date.parse(s));
    const hours = this.losses().steps.map((step) => {
      const next = Math.max(step.k, 1);
      const half = (times[next]! - times[next - 1]!) / 2; // a csomag lépésköze: 1 vagy 3 óra
      const at = step.at - localDayBounds(step.day)[0];
      return { step, day: days.indexOf(step.day), start: at - half, end: at + half };
    });
    const first = Math.min(...hours.map((h) => h.start));
    const span = Math.max(...hours.map((h) => h.end)) - first;
    const x = (day: number, at: number) =>
      (100 / days.length) * (day + DAY_GAP / 2 + ((at - first) / span) * (1 - DAY_GAP));
    return hours.map(({ step, day, start, end }) => ({
      step,
      x: x(day, start),
      w: x(day, end) - x(day, start),
    }));
  });

  protected readonly days = computed(() => {
    const format = new Intl.DateTimeFormat(this.lang(), { weekday: 'short' });
    const { days } = this.series().pack;
    return days.map((day, k) => ({
      day,
      name: format.format(localDayBounds(day)[0]),
      x: (100 * (k + 0.5)) / days.length,
    }));
  });

  protected readonly rows = computed(() => {
    const bars = this.bars();
    const { items } = this.losses();
    const points = this.shown()?.points;
    return (
      items
        .map((id, item) => ({
          id,
          points: points?.[item] ?? null,
          // amit a többi előrejelzés hozzáad, annak nincs sávja, csak száma
          path: bars
            .map((b) => `M${b.x} 0h${b.w}v${Math.max(0, b.step.losses[item]!)}h${-b.w}z`)
            .join(''),
        }))
        // kizárás ritkán van: csak akkor kap sort, ha az előrejelzésben valahol előfordul
        .filter(({ id }, item) => id !== 'cutoff' || bars.some(({ step }) => step.losses[item]))
    );
  });

  /** A mutatott lépés vagy az órás kocka időpontja; napi nézetben `null`. */
  private readonly hour = computed(() => {
    const { time } = this.frame();
    return this.inspected()?.at ?? (time.type === 'hour' ? Date.parse(time.valid) : null);
  });
  /** A jelölt óra vagy nap sávja; éjszaka nincs mit jelölni. */
  protected readonly mark = computed(() => {
    const hour = this.hour();
    if (hour !== null) return this.bars().find(({ step }) => step.at === hour) ?? { x: 0, w: 0 };
    const { days } = this.series().pack;
    const w = 100 / days.length;
    return { x: days.indexOf(frameDay(this.frame())) * w, w };
  });
  protected readonly label = computed(() => {
    const hour = this.hour();
    if (hour !== null) return this.clock(hour, { weekday: 'short' });
    const format = new Intl.DateTimeFormat(this.lang(), {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    return format.format(localDayBounds(frameDay(this.frame()))[0]);
  });

  /** A legnagyobb veszteség a mondathoz: a tényező, az értéke és az órája. */
  protected readonly worst = computed(() => {
    const shown = this.shown();
    if (!shown || shown.points[shown.worst.item]! < NOTABLE) return null;
    const { item, step } = shown.worst;
    const field = this.losses().factors[item];
    const value = field?.variable && this.series().values.get(field.variable)?.[step.k];
    const unit = this.manifest().points?.fields.find((f) => f.id === field?.variable)?.unit;
    const amount =
      typeof value === 'number' &&
      `${value.toLocaleString(this.lang(), { maximumFractionDigits: unit === 'mm/h' ? 1 : 0 })} ${unit}`;
    return {
      id: this.losses().items[item]!,
      detail: [amount, this.clock(step.at)].filter(Boolean).join(', '),
    };
  });

  protected readonly itemKey = (item: string): string =>
    item === 'cutoff' || item === 'members' ? `breakdown.${item}` : `point.factors.${item}`;
  protected readonly signed = (lost: number): string =>
    lost ? `${lost > 0 ? '−' : '+'}${Math.abs(lost)}` : '0';
  protected readonly color = indexColor;
  protected readonly round = Math.round;

  protected inspect(event: PointerEvent): void {
    const bars = this.bars();
    if (!bars.length) return;
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const x = (100 * (event.clientX - box.left)) / box.width;
    const distance = (bar: (typeof bars)[number]) => Math.abs(bar.x + bar.w / 2 - x);
    this.inspected.set(bars.reduce((a, b) => (distance(b) < distance(a) ? b : a)).step);
  }

  private clock(at: number, options?: Intl.DateTimeFormatOptions): string {
    return clockFormat(
      this.lang(),
      options && { hour: '2-digit', minute: '2-digit', ...options },
    ).format(at);
  }
}
