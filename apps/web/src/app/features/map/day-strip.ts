import {
  Component,
  type ElementRef,
  computed,
  effect,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { clockFormat } from '../../core/time/local-day';
import type { PointSeries } from '../../core/data/points';
import {
  type IndexLayer,
  type View,
  frameHours,
  frameKey,
  hoursToPosition,
  positionToHours,
} from './frames';
import { indexColor } from './legend';

/** Ennyire a sáv szélétől görget a naptár, hogy a fogantyú és a buborékja is látsszon. */
const SCROLL_MARGIN = 56;

/**
 * Alsó naptár az idővonallal: minden nap egy gomb (háttere a pont napi indexének színe félig
 * áttetszően), a felső élén a csúszka, amely a naptári időt követi: napi nézetben a nap közepén,
 * órásban a nap órájánál áll. Húzás közben folytonos, elengedéskor a legközelebbi kockára ugrik.
 */
@Component({
  selector: 'mj-day-strip',
  imports: [TranslocoDirective],
  template: `
    <div #scroller class="scroller" *transloco="let t; prefix: 'map'">
      <div class="track" [style.--f]="fill()">
        <input
          #range
          type="range"
          class="time"
          min="0"
          step="any"
          [max]="span()"
          [value]="hours()"
          [attr.aria-label]="t('time')"
          [attr.aria-valuetext]="valueText()"
          (input)="drag(range.valueAsNumber)"
          (change)="snap(range)"
        />
        @if (tipHour() || tipPremium()) {
          <span class="tip" aria-hidden="true">
            {{ tipHour() }}{{ tipHour() && tipPremium() ? ' · ' : ''
            }}{{ tipPremium() ? t('premium') : '' }}
          </span>
        }
        <div class="days" role="group" [attr.aria-label]="t('days.label')">
          @for (day of days(); track day.date) {
            <button
              type="button"
              [attr.aria-pressed]="day.date === current()"
              [attr.aria-label]="
                day.premium
                  ? t('days.premium', { day: day.long })
                  : day.value === null
                    ? day.long
                    : t('days.index', { day: day.long, value: day.value })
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
      </div>
    </div>
  `,
  styles: `
    :host {
      --thumb: 1rem;
      --line: 0.25rem;
      --tip-space: 1.75rem;
      display: block;
      min-inline-size: 0;
    }
    /* a felső sáv a buboréknak és a fogantyú felének kell; a panel fölé lóghat, ott a térképé */
    .scroller {
      margin-block-start: calc(-1 * var(--tip-space));
      padding: var(--tip-space) calc(var(--thumb) / 2) 0;
      overflow-x: auto;
      scrollbar-width: none;
      pointer-events: none;
    }
    .track {
      position: relative;
      inline-size: max-content;
      min-inline-size: 100%;
      pointer-events: auto;
    }
    .days {
      display: flex;
      gap: 2px;
    }
    button {
      display: grid;
      flex: 1 0 2.75rem;
      place-items: center;
      align-content: center;
      block-size: 2.5rem;
      padding: 0;
      border: 1px solid transparent; /* a szélét az üveg pereme rajzolja; nagy kontrasztú módban látszik */
      border-radius: var(--mj-radius-s);
      background: color-mix(in srgb, var(--tint) 50%, var(--mj-glass));
      backdrop-filter: var(--mj-glass-filter);
      box-shadow: var(--mj-shadow-rim);
      color: var(--mj-text);
      font: var(--mj-font-body);
      line-height: 1.1;
      cursor: pointer;
    }
    /* a kiválasztott nap benyomódik */
    button[aria-pressed='true'] {
      outline: 2px solid var(--mj-text);
      outline-offset: -2px;
      box-shadow: var(--mj-shadow-pressed);
    }
    .weekday {
      font-size: 0.6875rem;
      font-weight: 600;
    }
    .number {
      font-size: 0.875rem;
      font-weight: 700;
    }
    svg {
      inline-size: 0.875rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
    }

    /* a csúszka a napok felső élén; a fogantyú közepe pontosan a naptári időnél áll */
    .time {
      --fill: calc(var(--thumb) / 2 + var(--f) * (100% - var(--thumb)));
      position: absolute;
      inset-block-start: -0.75rem;
      inset-inline: calc(var(--thumb) / -2);
      z-index: 1;
      block-size: 1.5rem;
      margin: 0;
      background: none;
      appearance: none;
      cursor: pointer;
    }
    .time::-webkit-slider-runnable-track {
      block-size: var(--line);
      border-radius: 0;
      /* a vonal csak a napok fölött: a két szélén a fogantyú fél szélessége üres */
      background: linear-gradient(
        to right,
        transparent calc(var(--thumb) / 2),
        var(--mj-accent) calc(var(--thumb) / 2) var(--fill),
        var(--mj-chart-grid) var(--fill) calc(100% - var(--thumb) / 2),
        transparent calc(100% - var(--thumb) / 2)
      );
    }
    .time::-moz-range-track {
      block-size: var(--line);
      border-radius: 0;
      background: var(--mj-chart-grid);
    }
    .time::-moz-range-progress {
      block-size: var(--line);
      border-radius: 0;
      background: var(--mj-accent);
    }
    .time::-webkit-slider-thumb {
      inline-size: var(--thumb);
      block-size: var(--thumb);
      margin-block-start: calc((var(--line) - var(--thumb)) / 2);
      border: 2px solid var(--mj-surface-raised);
      border-radius: var(--mj-radius-s);
      background: var(--mj-accent);
      appearance: none;
    }
    .time::-moz-range-thumb {
      inline-size: var(--thumb);
      block-size: var(--thumb);
      box-sizing: border-box;
      border: 2px solid var(--mj-surface-raised);
      border-radius: var(--mj-radius-s);
      background: var(--mj-accent);
    }
    .tip {
      position: absolute;
      inset-block-end: calc(100% + var(--thumb) / 2 + 2px);
      inset-inline-start: calc(var(--f) * 100%);
      translate: calc(var(--f) * -100%) 0; /* a sáv elején balra, a végén jobbra zárt: nem lóg ki */
      padding: 0 var(--mj-space-2);
      border-radius: var(--mj-radius-s);
      background: var(--mj-accent);
      color: var(--mj-surface-raised);
      font-size: 0.75rem;
      font-weight: 600;
      line-height: 1.5;
      white-space: nowrap;
      pointer-events: none;
    }
  `,
})
export class DayStrip {
  /** A tevékenység napi kockái, időrendben: ezek a naptár napjai. */
  readonly frames = input.required<readonly IndexLayer[]>();
  /** A nézet kockái (napi vagy órás): a csúszka pozíciója ezek indexe. */
  readonly steps = input.required<readonly IndexLayer[]>();
  readonly view = input.required<View>();
  /** A kockák felolvasható neve (`aria-valuetext`). */
  readonly labels = input.required<readonly string[]>();
  readonly position = model.required<number>();
  readonly playing = model(false);
  /** A naptár pontjának idősorai csomagonként; amelyik napra nincs, az színezetlen. */
  readonly series = input<readonly (PointSeries | null)[]>([]);
  /** A Premium-napok zárva vannak. */
  readonly locked = input(true);
  readonly activity = input.required<string>();
  /** A térkép kockájának napja (`YYYY-MM-DD`). */
  readonly current = input<string>();
  readonly lang = input.required<string>();
  readonly picked = output<string>();

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly days = computed(() => {
    const means = new Map(
      this.series().flatMap((series) => {
        const values = series?.values.get(`${this.activity()}/day_mean`);
        return series?.pack.days.map((day, d) => [day, values?.[d] ?? null] as const) ?? [];
      }),
    );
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
      const value = means.get(date) ?? null;
      return {
        date,
        premium: this.locked() && frame.access === 'premium',
        value: value === null ? null : Math.round(value),
        tint: value === null ? 'transparent' : indexColor(value),
        weekday: short.format(time),
        number: time.getUTCDate(),
        long: long.format(time),
      };
    });
  });

  /** A csúszka tartománya órában: a naptár napjai. */
  protected readonly span = computed(() => Math.max(this.frames().length * 24, 1));
  // ponytail: a napok közti 2 px-es rés miatt a fogantyú legfeljebb 2 px-et téved; ha zavar, rés nélkül
  private readonly stepHours = computed(() => {
    const origin = this.frames()[0];
    return origin ? this.steps().map((f) => frameHours(f, frameKey(origin))) : [];
  });
  protected readonly hours = computed(() => positionToHours(this.stepHours(), this.position()));
  protected readonly fill = computed(() => Math.min(Math.max(this.hours() / this.span(), 0), 1));
  private readonly step = computed(() => this.steps()[Math.round(this.position())]);
  protected readonly valueText = computed(() => this.labels()[Math.round(this.position())] ?? '');

  private readonly hourFormat = computed(() => clockFormat(this.lang()));
  /** A buborék: órás nézetben az óra, zárt Premium kockán a címke. */
  protected readonly tipHour = computed(() => {
    const time = this.step()?.time;
    return this.view() === 'hour' && time?.type === 'hour'
      ? this.hourFormat().format(new Date(time.valid))
      : '';
  });
  protected readonly tipPremium = computed(
    () => this.locked() && this.step()?.access === 'premium',
  );

  constructor() {
    // lejátszáskor és napváltáskor a fogantyú a látható részen marad
    effect(() => {
      const fill = this.fill();
      const el = this.scroller()?.nativeElement;
      if (!el || el.scrollWidth <= el.clientWidth) return;
      const x = fill * el.scrollWidth;
      if (x < el.scrollLeft + SCROLL_MARGIN || x > el.scrollLeft + el.clientWidth - SCROLL_MARGIN) {
        el.scrollTo({ left: x - el.clientWidth / 2 });
      }
    });
  }

  protected drag(hours: number): void {
    this.playing.set(false);
    this.position.set(hoursToPosition(this.stepHours(), hours));
  }

  protected snap(range: HTMLInputElement): void {
    this.position.set(Math.round(this.position()));
    // ha a kocka nem változott, a kötés sem fut le, és a fogantyú a kattintás helyén maradna
    range.valueAsNumber = this.hours();
  }
}
