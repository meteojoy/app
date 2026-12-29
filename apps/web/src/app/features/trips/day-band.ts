import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { indexColor } from '../map/legend';

/**
 * Napi indexek színes sávja. A cella a térképhez hasonlóan halványul a bizonytalansággal (100 % →
 * fed, 0 % → 50 %). Számokkal minden nap egyforma; nélkülük a sáv egy tartózkodás, amelynek az első
 * és az utolsó napja fél súllyal számít, ezért keskenyebb.
 */
@Component({
  selector: 'mj-day-band',
  imports: [TranslocoDirective],
  template: `
    <ol *transloco="let t; prefix: 'trips'" class="band" [attr.aria-label]="label()">
      @for (day of days(); track day.date; let i = $index) {
        @let text = day.share === null ? t('day', day) : t('dayShare', day);
        <li [class.current]="i === current()" [attr.title]="text">
          <span class="visually-hidden">{{ text }}</span>
          @if (numbers()) {
            <span class="value" aria-hidden="true">{{ day.value }}</span>
          }
          <span class="bar" [style.background]="day.color" [style.opacity]="day.opacity"></span>
          @if (weekdays()) {
            <span class="value" aria-hidden="true">{{ day.day }}</span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
    }
    ol {
      display: flex;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      flex: 2 1 0;
    }
    :host(:not(.numbers)) li:is(:first-child, :last-child) {
      flex-grow: 1;
    }
    .bar {
      display: block;
      block-size: var(--mj-space-2);
      border-radius: var(--mj-radius-s);
    }
    .value {
      display: block;
      color: var(--mj-text-muted);
      font: var(--mj-font-data);
      text-align: center;
    }
    .current .value {
      color: var(--mj-text);
      font-weight: 600;
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
  host: { '[class.numbers]': 'numbers()' },
})
export class DayBand {
  /** A napok (`YYYY-MM-DD`); a többi sorozat ugyanebben a sorrendben. */
  readonly dates = input.required<readonly string[]>();
  readonly values = input.required<readonly (number | null)[]>();
  readonly predictability = input<readonly (number | null)[] | null>();
  readonly lang = input.required<string>();
  readonly label = input.required<string>();
  /** A kiemelt nap sorszáma. */
  readonly current = input<number>();
  readonly numbers = input(false);
  /** A napok rövid neve a sáv alatt. */
  readonly weekdays = input(false);

  protected readonly days = computed(() => {
    const format = new Intl.DateTimeFormat(this.lang(), { weekday: 'short', timeZone: 'UTC' });
    return this.dates().map((date, i) => {
      const value = this.values()[i] ?? null;
      const share = this.predictability()?.[i] ?? null;
      return {
        date,
        day: format.format(new Date(date)),
        value: value ?? '–',
        share,
        color: value === null ? 'none' : indexColor(value),
        opacity: share === null ? 1 : 0.5 + share / 200,
      };
    });
  });
}
