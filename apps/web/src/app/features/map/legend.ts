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
    .ticks {
      display: flex;
      justify-content: space-between;
      font-size: 0.75rem;
      color: var(--mj-text-muted);
    }
  `,
})
export class Legend {
  readonly activity = input.required<string>();
}

const STOPS = [0, 25, 50, 75, 100];

/** Az index színe ugyanabból a tokenskálából, amiből a térkép színtextúrája készül (sRGB-ben keverve). */
export function indexColor(value: number): string {
  const v = Math.min(Math.max(value, 0), 100);
  const i = Math.min(Math.floor(v / 25), 3);
  const t = (v - STOPS[i]!) / 25;
  return `color-mix(in srgb, var(--mj-index-${STOPS[i]}) ${Math.round((1 - t) * 100)}%, var(--mj-index-${STOPS[i + 1]}))`;
}
