import { Component, computed, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import type { PointSeries } from '../../core/data/points';
import { type IndexLayer, frameKey } from './frames';
import { indexColor } from './legend';

/** Alsó naptár: minden nap egy gomb, háttere a pont napi indexének színe félig áttetszően. */
@Component({
  selector: 'mj-day-strip',
  imports: [TranslocoDirective],
  template: `
    <div
      class="days"
      role="group"
      *transloco="let t; prefix: 'map.days'"
      [attr.aria-label]="t('label')"
    >
      @for (day of days(); track day.date) {
        <button
          type="button"
          [attr.aria-pressed]="day.date === current()"
          [attr.aria-label]="
            day.premium
              ? t('premium', { day: day.long })
              : day.value === null
                ? day.long
                : t('index', { day: day.long, value: day.value })
          "
          [style.--tint]="day.tint"
          (click)="picked.emit(day.date)"
        >
          <span class="weekday">{{ day.weekday }}</span>
          @if (day.premium) {
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.5 7.5h9V14h-9zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5" />
            </svg>
          } @else {
            <span class="number">{{ day.number }}</span>
          }
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    .days {
      display: flex;
      gap: var(--mj-space-1);
      overflow-x: auto;
      scrollbar-width: none;
    }
    button {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      min-inline-size: calc(var(--mj-touch-target) + var(--mj-space-2));
      min-block-size: calc(var(--mj-touch-target) + var(--mj-space-2));
      padding: 0;
      border: 1px solid var(--mj-text-muted);
      border-radius: var(--mj-radius-s);
      background: color-mix(in srgb, var(--tint) 50%, var(--mj-surface-raised));
      color: var(--mj-text);
      font: var(--mj-font-body);
      cursor: pointer;
    }
    button[aria-pressed='true'] {
      outline: 3px solid var(--mj-text);
      outline-offset: -3px;
    }
    .weekday {
      font-size: 0.75rem;
      font-weight: 600;
    }
    .number {
      font-weight: 700;
      line-height: 1;
    }
    svg {
      inline-size: var(--mj-space-4);
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
    }
  `,
})
export class DayStrip {
  /** A tevékenység napi kockái, időrendben. */
  readonly frames = input.required<readonly IndexLayer[]>();
  /** A naptár pontjának idősorai; ha nincs, a napok színezetlenek. */
  readonly series = input<PointSeries | null>();
  readonly activity = input.required<string>();
  /** A térkép kockájának napja (`YYYY-MM-DD`). */
  readonly current = input<string>();
  readonly lang = input.required<string>();
  readonly picked = output<string>();

  protected readonly days = computed(() => {
    const series = this.series();
    const means = series?.values.get(`${this.activity()}/day_mean`);
    const short = new Intl.DateTimeFormat(this.lang(), { weekday: 'short', timeZone: 'UTC' });
    const long = new Intl.DateTimeFormat(this.lang(), {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    return this.frames().map((frame) => {
      const date = frameKey(frame);
      const time = new Date(date);
      const d = series?.pack.days.indexOf(date) ?? -1;
      const value = d >= 0 ? (means?.[d] ?? null) : null;
      return {
        date,
        premium: frame.access === 'premium',
        value: value === null ? null : Math.round(value),
        tint: value === null ? 'transparent' : indexColor(value),
        weekday: short.format(time),
        number: time.getUTCDate(),
        long: long.format(time),
      };
    });
  });
}
