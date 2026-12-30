import { Component, computed, input } from '@angular/core';
import type { Phenomenon } from '@meteojoy/contracts';
import type { Sky } from '../point/sky';
import { SkyIcon } from '../point/sky-icon';

const sky = (seen: Partial<Sky>): Sky => ({
  oktas: 8,
  clouds: [],
  precipitation: null,
  thunder: false,
  night: false,
  temperature: 0,
  daily: true,
  ...seen,
});

/** Amit a buborék égképe is tud, azt az rajzolja; a többinek itt van rajza. */
const SKIES: Partial<Record<Phenomenon, Sky>> = {
  sun: sky({ oktas: 0 }),
  partly: sky({ oktas: 4 }),
  cloud: sky({}),
  cirrus: sky({ oktas: 3, clouds: ['cirrus'] }),
  cirrostratus: sky({ clouds: ['cirrostratus'] }),
  altocumulus: sky({ oktas: 4, clouds: ['altocumulus'] }),
  altostratus: sky({ clouds: ['altostratus'] }),
  cumulus: sky({ oktas: 4, clouds: ['cumulus'] }),
  stratocumulus: sky({ clouds: ['stratocumulus'] }),
  stratus: sky({ clouds: ['stratus'] }),
  nimbostratus: sky({ clouds: ['nimbostratus'], precipitation: 'rain' }),
  cumulonimbus: sky({ clouds: ['cumulonimbus'] }),
  rain: sky({ precipitation: 'rain' }),
  snow: sky({ precipitation: 'snow' }),
  thunder: sky({ clouds: ['cumulonimbus'], thunder: true }),
  ice: sky({ precipitation: 'ice' }),
};

/** Egy észlelhető jelenség ikonja. Díszítés, a nevét a mellette lévő felirat mondja ki. */
@Component({
  selector: 'mj-phenomenon-icon',
  imports: [SkyIcon],
  template: `
    @if (sky(); as sky) {
      <mj-sky-icon [sky]="sky" />
    } @else {
      <svg viewBox="0 0 48 48" aria-hidden="true">
        @switch (id()) {
          @case ('fog') {
            <path
              d="M5 15c5-4 8 4 13 0s8 4 13 0 8 4 12 0M5 25c5-4 8 4 13 0s8 4 13 0 8 4 12 0M5 35c5-4 8 4 13 0s8 4 13 0 8 4 12 0"
            />
          }
          @case ('wind') {
            <path
              d="M5 18h24a5.5 5.5 0 1 0-5.5-5.5M5 26h32a5.5 5.5 0 1 1-5.5 5.5M5 34h16a4.5 4.5 0 1 1-4.5 4.5"
            />
          }
          @case ('cloud-sea') {
            <path class="peak" d="M25 7l13 25H12z" />
            <path class="sea" d="M3 43V32c3-5 9-5 12 0 3-5 9-5 12 0 3-5 9-5 12 0 2-3 4-4 6-3v14z" />
          }
        }
      </svg>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    mj-sky-icon {
      block-size: 100%;
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      fill: none;
      stroke: var(--mj-chart-cloud);
      stroke-width: 3;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .peak {
      fill: var(--mj-text-muted);
      stroke: none;
    }
    .sea {
      fill: var(--mj-chart-cloud);
      stroke: var(--mj-surface-raised);
      stroke-width: 1.5;
    }
  `,
})
export class PhenomenonIcon {
  readonly id = input.required<Phenomenon>();
  protected readonly sky = computed(() => SKIES[this.id()]);
}
