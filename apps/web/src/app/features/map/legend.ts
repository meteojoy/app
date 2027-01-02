import { Component, computed, input } from '@angular/core';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import type { View } from './frames';
import {
  FULL_CHANGE,
  FULL_SUN_HOURS,
  LEAST_CERTAIN,
  type Replacement,
  SCALES,
  isRaw,
  rawLabel,
  tokensOf,
} from './scales';

/** Jelmagyarázat: ugyanazokból a tokenekből, mint a térkép színskála-textúrája. */
@Component({
  selector: 'mj-legend',
  imports: [TranslocoDirective, TranslocoPipe],
  template: `
    <figure *transloco="let t; prefix: 'map.legend'">
      @if (replacement() === 'change') {
        <figcaption>{{ t('change') }}</figcaption>
        <div class="ramp" [style.background]="gradient()" aria-hidden="true"></div>
        <div class="ticks">
          <span>−{{ fullChange }} · {{ t('worse') }}</span>
          <span>+{{ fullChange }} · {{ t('better') }}</span>
        </div>
      } @else if (replacement() === 'sunshine') {
        <figcaption>{{ t('sunshine') }}</figcaption>
        <div class="ramp" [style.background]="gradient()" aria-hidden="true"></div>
        <div class="ticks">
          <span>0</span>
          <span>{{ fullSun / 2 }}</span>
          <span>{{ t('fullSun', { hours: fullSun }) }}</span>
        </div>
      } @else if (replacement() === 'certainty') {
        <figcaption>{{ t('certainty') }}</figcaption>
        <div class="ramp" [style.background]="gradient()" aria-hidden="true"></div>
        <div class="ticks">
          <span>{{ t('leastCertain', { value: leastCertain }) }}</span>
          <span>100%</span>
        </div>
      } @else if (raw(); as raw) {
        <figcaption>{{ raw.label | transloco }}, {{ unit() }}</figcaption>
        <div class="ramp" [style.background]="gradient()" aria-hidden="true"></div>
        <div class="ticks">
          @for (tick of raw.ticks; track $index) {
            <span>{{ tick }}</span>
          }
        </div>
      } @else {
        <figcaption>{{ t('title', { activity: activity() }) }}</figcaption>
        <div class="ramp" aria-hidden="true"></div>
        <div class="ticks">
          <span>0 · {{ t('poor') }}</span>
          <span>100 · {{ t('good') }}</span>
        </div>
      }
      @if (uncertainty() && !replacement()) {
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
      }
      @if (warning(); as text) {
        <p class="uncertainty">
          <span class="swatch hatch other" aria-hidden="true"></span>
          {{ t('warning', { text }) }}
        </p>
      }
      @if (thunder() || warning()) {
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
    .other {
      background: repeating-linear-gradient(45deg, var(--mj-warning) 0 2px, transparent 2px 5px);
    }
    .official {
      margin: 0;
      font-size: 0.75rem;
      color: var(--mj-text-muted);
    }
    /* a kártya itt a tartalmához igazodik, a hosszú mondat ne szélesítse */
    @media (min-width: 48rem) {
      .official {
        max-inline-size: 14rem;
      }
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
  /** A tevékenység figyelmeztetése, ha a térkép csíkozással mutatja. */
  readonly warning = input<string>();
  /** A térkép ezt a réteget mutatja az index helyett, és ebben a mértékegységben. */
  readonly replacement = input<Replacement>();
  readonly unit = input<string>();
  readonly view = input.required<View>();
  readonly lang = input.required<string>();
  private readonly scale = computed(() => {
    const id = this.replacement();
    return id && SCALES[id][this.view()];
  });
  protected readonly gradient = computed(() => {
    const scale = this.scale();
    return (
      scale &&
      `linear-gradient(to right, ${tokensOf(scale)
        .map((token) => `var(${token})`)
        .join(', ')})`
    );
  });
  /** Nyers réteg: a neve és az öt szín értéke; a skála felső vége nyitott, a százaléké nem. */
  protected readonly raw = computed(() => {
    const id = this.replacement();
    const scale = this.scale();
    if (!id || !scale || !isRaw(id)) return undefined;
    const ticks = scale.stops.map((stop) => stop.toLocaleString(this.lang()).replace('-', '−'));
    if (id !== 'cloud') ticks.push(`${ticks.pop()}+`);
    return { label: rawLabel(id, this.view()), ticks };
  });
  protected readonly fullSun = FULL_SUN_HOURS;
  protected readonly fullChange = FULL_CHANGE;
  protected readonly leastCertain = LEAST_CERTAIN;
}

const STOPS = [0, 25, 50, 75, 100];

/** Az index színe ugyanabból a tokenskálából, amiből a térkép színtextúrája készül (sRGB-ben keverve). */
export function indexColor(value: number): string {
  const v = Math.min(Math.max(value, 0), 100);
  const i = Math.min(Math.floor(v / 25), 3);
  const t = (v - STOPS[i]!) / 25;
  return `color-mix(in srgb, var(--mj-index-${STOPS[i]}) ${Math.round((1 - t) * 100)}%, var(--mj-index-${STOPS[i + 1]}))`;
}
