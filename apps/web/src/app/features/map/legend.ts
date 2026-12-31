import { Component, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

/**
 * A napsütés-skála felső vége, óra. Nyáron ennél több is lehet, de 12 óra fölött már mindegy; télen
 * viszont a legfeljebb 8–9 óra így is a skála kétharmadát kitölti.
 */
export const FULL_SUN_HOURS = 12;

/** A változás-skála két vége, pont. Egy nap alatt ennél nagyobb változás a terület 1–5%-án van. */
export const FULL_CHANGE = 30;

/**
 * A megbízhatóság-skála alsó vége, %. Négy évszakon mérve a 3. napon a terület 95%-a e fölött van,
 * a medián 88%: a 0-tól induló skálán szinte minden egyszínű lenne. A 7–12. napon a terület
 * negyede-harmada ez alatt van, ott a skála alja telít.
 */
export const LEAST_CERTAIN = 50;

/** Az index helyett látszó réteg (`map-layers.ts`, `replacesIndex`), és a skálája két vége. */
export const REPLACEMENT_DOMAIN = {
  change: [-FULL_CHANGE, FULL_CHANGE],
  sunshine: [0, FULL_SUN_HOURS],
  certainty: [LEAST_CERTAIN, 100],
} satisfies Record<string, [number, number]>;
export type Replacement = keyof typeof REPLACEMENT_DOMAIN;
export const REPLACEMENTS = Object.keys(REPLACEMENT_DOMAIN) as Replacement[];

/** Jelmagyarázat: ugyanazokból a tokenekből, mint a térkép színskála-textúrája. */
@Component({
  selector: 'mj-legend',
  imports: [TranslocoDirective],
  template: `
    <figure *transloco="let t; prefix: 'map.legend'">
      @if (replacement() === 'change') {
        <figcaption>{{ t('change') }}</figcaption>
        <div class="ramp change" aria-hidden="true"></div>
        <div class="ticks">
          <span>−{{ fullChange }} · {{ t('worse') }}</span>
          <span>+{{ fullChange }} · {{ t('better') }}</span>
        </div>
      } @else if (replacement() === 'sunshine') {
        <figcaption>{{ t('sunshine') }}</figcaption>
        <div class="ramp sun" aria-hidden="true"></div>
        <div class="ticks">
          <span>0</span>
          <span>{{ fullSun / 2 }}</span>
          <span>{{ t('fullSun', { hours: fullSun }) }}</span>
        </div>
      } @else if (replacement() === 'certainty') {
        <figcaption>{{ t('certainty') }}</figcaption>
        <div class="ramp certainty" aria-hidden="true"></div>
        <div class="ticks">
          <span>{{ t('leastCertain', { value: leastCertain }) }}</span>
          <span>100%</span>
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
    .sun {
      background: linear-gradient(
        to right,
        var(--mj-sunshine-0),
        var(--mj-sunshine-25),
        var(--mj-sunshine-50),
        var(--mj-sunshine-75),
        var(--mj-sunshine-100)
      );
    }
    .change {
      background: linear-gradient(
        to right,
        var(--mj-change-0),
        var(--mj-change-25),
        var(--mj-change-50),
        var(--mj-change-75),
        var(--mj-change-100)
      );
    }
    .certainty {
      background: linear-gradient(
        to right,
        var(--mj-certainty-0),
        var(--mj-certainty-25),
        var(--mj-certainty-50),
        var(--mj-certainty-75),
        var(--mj-certainty-100)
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
  /** A térkép ezt a réteget mutatja az index helyett. */
  readonly replacement = input<Replacement>();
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
