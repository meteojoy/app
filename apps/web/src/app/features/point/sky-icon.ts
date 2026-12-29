import { Component, computed, input } from '@angular/core';
import type { CloudKind, Sky } from './sky';

/** Ezek a felhők átengedik a nap vagy a hold fényét; a legmagasabbtól lefelé. */
const THIN: readonly CloudKind[] = ['cirrus', 'cirrostratus', 'altocumulus', 'altostratus'];

/**
 * Az ég képe: nap vagy hold, előtte a felhők a saját szintjükön (fent a magas, lent az alacsony),
 * alattuk a csapadék. Díszítés, a tartalmát a mellette lévő szöveg mondja el.
 */
@Component({
  selector: 'mj-sky-icon',
  template: `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      @if (light(); as light) {
        <g [attr.transform]="light.at" [attr.opacity]="light.opacity">
          @if (sky().night) {
            <path class="moon" d="M31 29A13 13 0 1 1 21 11a10.5 10.5 0 0 0 10 18z" />
          } @else {
            <circle class="sun" cx="24" cy="24" r="9" />
            <path
              class="rays"
              d="M24 5.5v5M24 37.5v5M5.5 24h5M37.5 24h5M10.9 10.9l3.6 3.6M33.5 33.5l3.6 3.6M10.9 37.1l3.6-3.6M33.5 14.5l3.6-3.6"
            />
          }
        </g>
      }
      @for (cloud of clouds(); track cloud) {
        <g [attr.transform]="shift(cloud)">
          @switch (cloud) {
            @case ('cirrus') {
              <path
                class="wisp"
                d="M5 17c9 0 17-3 24-8 3-2 6 0 4 3M11 24c9 0 17-3 23-7M20 30c7-1 13-3 19-7 3-1 5 1 3 3"
              />
            }
            @case ('cirrostratus') {
              @if (thin()) {
                <circle class="halo" cx="24" cy="22" r="18" />
              }
              <path class="wisp" d="M4 17c12-3 28-3 40 0M4 24c12-3 28-3 40 0M4 31c12-3 28-3 40 0" />
            }
            @case ('altocumulus') {
              <path
                class="puffs"
                d="M9 21h4M19 20h5M30 21h4M5 28h5M16 28h6M28 28h5M39 28h3M11 35h5M22 35h6M34 35h4"
              />
            }
            @case ('altostratus') {
              <path class="sheet" d="M7 19h34M4 26h40M8 33h32" />
            }
            @case ('stratus') {
              <path class="bars" d="M12 27h26M6 34h36M10 41h30" />
            }
            @case ('stratocumulus') {
              <path
                class="body"
                d="M8 40a5.5 5.5 0 0 1-.6-11 6.5 6.5 0 0 1 10.9-3.2 7 7 0 0 1 12.2-.4 6.5 6.5 0 0 1 10.3 3.7A5.5 5.5 0 0 1 40 40z"
              />
              <path
                class="crease"
                d="M6 34.5c2.5-3.5 7-3.5 9 0 2-3.5 7-3.5 9 0 2-3.5 7-3.5 9 0 2-3.5 6.5-3.5 9 0"
              />
            }
            @case ('nimbostratus') {
              <path
                class="body dark"
                d="M8 32a6 6 0 0 1-1-11.9A7.5 7.5 0 0 1 19 15a8 8 0 0 1 14-.5 7.5 7.5 0 0 1 8.5 6A6 6 0 0 1 40 32z"
              />
            }
            @case ('cumulonimbus') {
              <path
                class="body dark"
                d="M2 6.5C14 4.5 34 4.5 46 6.5c-2 3.5-6 4.5-10 5 2.5 1 4 3 3.8 5.2a7.8 7.8 0 0 1-1.8 15.3H10a7.3 7.3 0 0 1-2.3-14.2c-.2-3 1.8-5.3 4.3-6.3-4-.5-8-1.5-10-5z"
              />
            }
            @default {
              <path
                class="body"
                d="M12 40a7.5 7.5 0 0 1-.8-15 9 9 0 0 1 16.6-4.2A8 8 0 0 1 38.5 27a6.6 6.6 0 0 1-1 13z"
              />
            }
          }
        </g>
      }
      @if (sky().thunder) {
        <path class="bolt" d="M25 27l-6 10h5l-2 8 8-11h-5l3-7z" />
      }
      @if (drops(); as drops) {
        <path class="drops" [attr.d]="drops" />
      }
      @for (x of flakes(); track x) {
        <path
          class="flake"
          [attr.transform]="'translate(' + x + (x === 24 ? ' 42.5)' : ' 40)')"
          d="M0-4.4v8.8M-3.8-2.2l7.6 4.4M-3.8 2.2l7.6-4.4M-1.3-4.2L0-2.9l1.3-1.3M-1.3 4.2L0 2.9l1.3 1.3"
        />
      }
      @if (sky().precipitation === 'ice') {
        <path class="drops" d="M7 46h34" />
      }
    </svg>
  `,
  styles: `
    :host {
      --cloud: light-dark(
        var(--mj-chart-cloud),
        color-mix(in srgb, var(--mj-chart-cloud) 45%, var(--mj-text))
      );
      display: block;
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      fill: none;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sun,
    .moon {
      fill: var(--mj-brand-sun);
    }
    .rays {
      stroke: var(--mj-brand-sun);
      stroke-width: 2.5;
    }
    /* a kontúr a háttér színe: elválasztja a felhőt a naptól és a másik felhőtől */
    .body {
      fill: var(--cloud);
      stroke: var(--mj-surface-raised);
      stroke-width: 1.5;
    }
    .dark {
      fill: light-dark(
        color-mix(in srgb, var(--mj-chart-cloud) 60%, var(--mj-text)),
        var(--mj-chart-cloud)
      );
    }
    .crease {
      stroke: var(--mj-surface-raised);
      stroke-width: 1.5;
    }
    .wisp,
    .halo {
      stroke: var(--cloud);
      stroke-width: 1.8;
    }
    .halo {
      stroke-dasharray: 1 3;
    }
    .puffs {
      stroke: var(--cloud);
      stroke-width: 5;
    }
    .sheet {
      stroke: var(--cloud);
      stroke-width: 4.5;
      opacity: 0.8;
    }
    .bars {
      stroke: var(--cloud);
      stroke-width: 5;
    }
    .drops {
      stroke: var(--mj-chart-precip);
      stroke-width: 2.4;
    }
    /* jégkék: fehéren a világos panelen eltűnne, az eső kékjével összemosódna */
    .flake {
      stroke: color-mix(
        in srgb,
        var(--mj-chart-precip) 60%,
        light-dark(var(--mj-surface-raised), var(--mj-text))
      );
      stroke-width: 1.4;
    }
    .bolt {
      fill: var(--mj-brand-sun);
      stroke: var(--mj-surface-raised);
      stroke-width: 1;
    }
  `,
})
export class SkyIcon {
  readonly sky = input.required<Sky>();

  /** A két legnagyobb, a magasabb hátul. Felhőszintek nélkül egy általános felhő. */
  protected readonly clouds = computed((): (CloudKind | 'cloud')[] => {
    const { clouds, oktas } = this.sky();
    if (!clouds.length) return oktas || this.wet() ? ['cloud'] : [];
    const level = (kind: CloudKind) => (THIN.includes(kind) ? THIN.indexOf(kind) : THIN.length);
    return clouds.slice(0, 2).sort((a, b) => level(a) - level(b));
  });
  /** Esőcsíkok; zivatarnál csak a villám két oldalán. */
  protected readonly drops = computed(() => {
    const { precipitation, thunder } = this.sky();
    if (precipitation === 'ice') return 'M15 35l-2 6M25 35l-2 6M35 35l-2 6';
    if (precipitation === 'sleet') return 'M13 36l-2.5 8M38 36l-2.5 8';
    if (precipitation === 'shower' || (precipitation === 'rain' && thunder)) {
      return 'M15 36l-2.5 8M36 36l-2.5 8';
    }
    return precipitation === 'rain'
      ? 'M13 36l-2.5 8M21.5 36l-2.5 8M30 36l-2.5 8M38.5 36l-2.5 8'
      : null;
  });
  /** A hópelyhek helye balról jobbra. */
  protected readonly flakes = computed((): number[] => {
    const { precipitation, thunder } = this.sky();
    if (precipitation === 'sleet') return thunder ? [] : [24];
    if (precipitation === 'snow' && !thunder) return [11, 24, 37];
    return precipitation === 'snow' || precipitation === 'snowShower' ? [12, 36] : [];
  });
  private readonly wet = computed(() => this.sky().precipitation !== null);
  /** Nincs vastag, alacsony felhő: a fény középen van, a felhők kitöltik a képet. */
  protected readonly thin = computed(() =>
    this.clouds().every((kind) => kind !== 'cloud' && THIN.includes(kind)),
  );
  /** A nap vagy a hold: vastag felhő mögül jobbra fent, zárt égen és zivatarban nem látszik. */
  protected readonly light = computed(() => {
    const { oktas, clouds } = this.sky();
    if (!this.clouds().length) return { at: null, opacity: 1 };
    if (this.thin()) return { at: 'translate(3.6 1.6) scale(.85)', opacity: oktas < 7 ? 1 : 0.55 };
    if (oktas >= 7 || clouds.includes('cumulonimbus')) return null;
    return {
      at: this.wet() ? 'translate(21 -2) scale(.6)' : 'translate(16 -4) scale(.72)',
      opacity: 1,
    };
  });

  /** A magas felhő az alacsony fölé, az alacsony a csapadék fölé húzódik. */
  protected shift(cloud: CloudKind | 'cloud'): string | null {
    if (cloud !== 'cloud' && THIN.includes(cloud)) {
      return this.thin() ? null : 'translate(4 -6) scale(.8)';
    }
    const own = cloud === 'nimbostratus' || cloud === 'cumulonimbus'; // a rajzuk eleve magasan van
    return this.wet() && !own ? 'translate(0 -7)' : null;
  }
}
