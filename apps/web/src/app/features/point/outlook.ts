import { Component, computed, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { indexColor } from '../map/legend';
import type { OutlookDay } from './point-view';

/**
 * A következő napok, EPSgram módra: naponként az ENS 10–90. percentilises sávja dobozként, benne
 * vonás a napi indexnél (a térkép száma), alatta a nap és a predictability. Egy pillantásra látszik, ahogy a
 * bizonytalanság napról napra nő. Csak az ENS által fedett napok kerülnek bele. Egy napra koppintva
 * a térkép arra a napra ugrik.
 */
@Component({
  selector: 'mj-outlook',
  imports: [TranslocoDirective],
  template: `
    @if (columns().length) {
      <figure *transloco="let t; prefix: 'map.point.outlook'">
        <figcaption>{{ t('title') }}</figcaption>
        <ol>
          @for (d of columns(); track d.day) {
            <li>
              <button
                type="button"
                [attr.aria-pressed]="d.day === selected()"
                (click)="picked.emit(d.day)"
              >
                <span class="visually-hidden">
                  {{
                    t('day', {
                      day: d.label,
                      value: d.value,
                      low: d.low,
                      high: d.high,
                      share: d.predictability,
                    })
                  }}
                </span>
                <span class="plot" aria-hidden="true">
                  <span
                    class="band"
                    [style.inset-block]="d.inset"
                    [style.background]="d.band"
                  ></span>
                  <span
                    class="tick"
                    [style.inset-block-end.%]="d.value"
                    [style.background]="d.color"
                  >
                  </span>
                </span>
                <span class="label" aria-hidden="true">{{ d.label }}</span>
                <span class="share" aria-hidden="true">{{ d.predictability }}%</span>
              </button>
            </li>
          }
        </ol>
      </figure>
    }
  `,
  styles: `
    figure {
      margin: 0;
    }
    figcaption {
      color: var(--mj-text-muted);
      font: var(--mj-font-small);
    }
    ol {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      margin: 0;
      padding: 0;
      border-radius: var(--mj-radius-s);
      background: var(--mj-surface-raised);
      list-style: none;
    }
    /* az oszlop gomb: koppintásra a térkép arra a napra ugrik */
    button {
      display: grid;
      justify-items: center;
      inline-size: 100%;
      min-block-size: var(--mj-touch-target);
      padding: 0;
      border: 0;
      border-radius: var(--mj-radius-s);
      background: none;
      color: inherit;
      font: var(--mj-font-small);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    /* a térkép napja: benyomva, mint a napnaptár kiválasztott napja */
    button[aria-pressed='true'] {
      box-shadow: var(--mj-shadow-pressed);
    }
    /* hajszálvonalak 0-nál, 50-nél és 100-nál */
    .plot {
      position: relative;
      inline-size: 100%;
      block-size: 3.5rem;
      background:
        linear-gradient(var(--mj-chart-grid) 0 0) top / 100% 1px no-repeat,
        linear-gradient(var(--mj-chart-grid) 0 0) center / 100% 1px no-repeat,
        linear-gradient(var(--mj-chart-grid) 0 0) bottom / 100% 1px no-repeat;
    }
    .band,
    .tick {
      position: absolute;
      inset-inline-start: 50%;
      translate: -50% 0;
    }
    /* a keskeny (néhány pontos) sáv is látsszon: legalább a vonás vastagsága */
    .band {
      inline-size: var(--mj-space-3);
      min-block-size: 2px;
      border-radius: var(--mj-radius-s);
    }
    .tick {
      inline-size: var(--mj-space-4);
      block-size: 2px;
      box-shadow: 0 0 0 1px var(--mj-surface-raised);
      translate: -50% 50%;
    }
    .label {
      color: var(--mj-text);
    }
    .share {
      color: var(--mj-text-muted);
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class Outlook {
  readonly days = input.required<readonly OutlookDay[]>();
  /** A térkép napja. */
  readonly selected = input<string>();
  readonly lang = input.required<string>();
  /** A koppintott nap (YYYY-MM-DD). */
  readonly picked = output<string>();

  private readonly weekday = computed(
    () => new Intl.DateTimeFormat(this.lang(), { weekday: 'short', timeZone: 'UTC' }),
  );

  protected readonly columns = computed(() =>
    this.days()
      .filter(
        (d): d is { [K in keyof OutlookDay]: NonNullable<OutlookDay[K]> } =>
          d.value !== null && d.low !== null && d.high !== null && d.predictability !== null,
      )
      .map((d) => {
        const round = (v: number) => Math.round(v);
        return {
          day: d.day,
          label: this.weekday().format(new Date(d.day)),
          value: round(d.value),
          low: round(d.low),
          high: round(d.high),
          predictability: round(d.predictability),
          inset: `${100 - d.high}% ${d.low}%`,
          color: indexColor(d.value),
          band: `color-mix(in srgb, ${indexColor(d.value)} 45%, transparent)`,
        };
      }),
  );
}
