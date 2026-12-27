import { Component, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

/** Jelmagyarázat: ugyanazokból a tokenekből, mint a térkép színskála-textúrája. */
@Component({
  selector: 'mj-legend',
  imports: [TranslocoDirective],
  template: `
    <figure *transloco="let t; prefix: 'map.legend'">
      <figcaption>{{ t('title', { activity: activity() }) }}</figcaption>
      <div class="ramp" aria-hidden="true"></div>
      <div class="ticks">
        <span>0 · {{ t('poor') }}</span>
        <span>100 · {{ t('good') }}</span>
      </div>
      @if (uncertainty()) {
        <p class="uncertainty">
          <span class="swatch" aria-hidden="true"></span>
          {{ t('uncertainty') }}
        </p>
      }
      @if (thunder()) {
        <p class="uncertainty">
          <span class="swatch hatch" aria-hidden="true"></span>
          {{ t('thunder') }}
        </p>
        <p class="official">
          {{ t('notWarning') }}
          <a href="https://www.meteoalarm.org/" target="_blank" rel="noopener">{{
            t('official')
          }}</a>
        </p>
      }
    </figure>
  `,
  styles: `
    figure {
      margin: 0;
      min-inline-size: 10rem;
    }
    figcaption {
      font: var(--mj-font-title);
      font-size: 0.875rem;
    }
    .ramp {
      block-size: var(--mj-space-2);
      border-radius: var(--mj-radius-full);
      background: linear-gradient(
        to right,
        var(--mj-index-0),
        var(--mj-index-25),
        var(--mj-index-50),
        var(--mj-index-75),
        var(--mj-index-100)
      );
    }
    .ticks,
    .uncertainty {
      display: flex;
      justify-content: space-between;
      font-size: 0.75rem;
      color: var(--mj-text-muted);
    }
    .uncertainty {
      align-items: center;
      justify-content: start;
      gap: var(--mj-space-2);
      margin: var(--mj-space-1) 0 0;
    }
    /* ugyanaz a szín teljes és fél átlátszatlansággal: így néz ki a biztos és a bizonytalan */
    .swatch {
      flex: none;
      inline-size: var(--mj-space-4);
      block-size: var(--mj-space-2);
      border-radius: var(--mj-radius-full);
      background: linear-gradient(
        to right,
        var(--mj-index-75),
        color-mix(in srgb, var(--mj-index-75) 50%, transparent)
      );
    }
    .hatch {
      block-size: var(--mj-space-3);
      border-radius: var(--mj-radius-s);
      background: repeating-linear-gradient(135deg, var(--mj-thunder) 0 2px, transparent 2px 5px);
    }
    .official {
      max-inline-size: 14rem;
      margin: 0;
      font-size: 0.75rem;
      color: var(--mj-text-muted);
    }
    a {
      color: inherit;
    }
  `,
})
export class Legend {
  readonly activity = input.required<string>();
  /** A térkép az index átlátszóságával mutatja a bizonytalanságot. */
  readonly uncertainty = input(false);
  /** A térkép csíkozással mutatja a zivatar esélyét. */
  readonly thunder = input(false);
}

const STOPS = [0, 25, 50, 75, 100];

/** Az index színe ugyanabból a tokenskálából, amiből a térkép színtextúrája készül (sRGB-ben keverve). */
export function indexColor(value: number): string {
  const v = Math.min(Math.max(value, 0), 100);
  const i = Math.min(Math.floor(v / 25), 3);
  const t = (v - STOPS[i]!) / 25;
  return `color-mix(in srgb, var(--mj-index-${STOPS[i]}) ${Math.round((1 - t) * 100)}%, var(--mj-index-${STOPS[i + 1]}))`;
}
