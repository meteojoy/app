import { Component, input } from '@angular/core';

interface LogoShape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  round?: boolean;
}

/** A logó rajzterülete a betűtípus egységeiben. */
export const LOGO_BOX = { x: 54, y: -721, width: 4464, height: 939 };

/** A logó alakzatai adatként: a fejléc SVG-je és a megosztott kártya vászna is ebből rajzol. */
export const LOGO_SHAPES: readonly LogoShape[] = [
  // „meteo”
  {
    d: 'M54 0V-486H207V0ZM365 0V-284Q365 -320 342 -341Q320 -362 286 -362Q264 -362 246 -352Q228 -343 217 -326Q207 -308 207 -284L148 -310Q148 -368 173 -409Q198 -450 241 -473Q284 -496 338 -496Q388 -496 429 -473Q470 -450 494 -409Q518 -368 518 -310V0ZM676 0V-284Q676 -320 654 -341Q631 -362 598 -362Q575 -362 557 -352Q538 -343 528 -326Q518 -308 518 -284L430 -296Q432 -358 459 -402Q486 -447 532 -472Q578 -496 635 -496Q690 -496 734 -472Q778 -449 804 -406Q829 -362 829 -301V0ZM1150 11Q1071 11 1010 -22Q949 -54 914 -112Q879 -170 879 -243Q879 -316 913 -373Q947 -430 1006 -464Q1066 -497 1139 -497Q1211 -497 1266 -466Q1322 -434 1353 -380Q1385 -324 1385 -254Q1385 -240 1383 -226Q1382 -212 1378 -193L959 -192V-296L1313 -298L1247 -254Q1246 -296 1233 -323Q1221 -351 1198 -366Q1175 -380 1140 -380Q1104 -380 1078 -364Q1051 -347 1037 -317Q1023 -286 1023 -244Q1023 -201 1038 -170Q1053 -140 1082 -123Q1110 -107 1150 -107Q1186 -107 1215 -119Q1244 -132 1266 -156L1350 -72Q1314 -31 1263 -10Q1212 11 1150 11ZM1511 0V-687H1664V0ZM1401 -356V-486H1774V-356ZM2065 11Q1986 11 1924 -22Q1863 -54 1828 -112Q1793 -170 1793 -243Q1793 -316 1827 -373Q1862 -430 1921 -464Q1980 -497 2054 -497Q2126 -497 2181 -466Q2236 -434 2268 -380Q2299 -324 2299 -254Q2299 -240 2298 -226Q2296 -212 2292 -193L1873 -192V-296L2227 -298L2161 -254Q2160 -296 2148 -323Q2136 -351 2112 -366Q2089 -380 2055 -380Q2019 -380 1992 -364Q1966 -347 1951 -317Q1937 -286 1937 -244Q1937 -201 1952 -170Q1968 -140 1996 -123Q2025 -107 2064 -107Q2100 -107 2129 -119Q2158 -132 2180 -156L2264 -72Q2228 -31 2177 -10Q2126 11 2065 11ZM2591 11Q2515 11 2455 -22Q2395 -56 2360 -114Q2325 -172 2325 -244Q2325 -316 2360 -373Q2394 -430 2455 -464Q2515 -497 2590 -497Q2666 -497 2726 -464Q2786 -430 2821 -373Q2856 -316 2856 -244Q2856 -172 2822 -114Q2787 -56 2727 -22Q2667 11 2591 11ZM2590 -128Q2623 -128 2648 -142Q2673 -157 2687 -183Q2701 -210 2701 -244Q2701 -278 2687 -303Q2672 -329 2648 -344Q2623 -358 2590 -358Q2558 -358 2533 -343Q2508 -328 2494 -303Q2480 -277 2480 -243Q2480 -210 2494 -183Q2508 -157 2533 -142Q2558 -128 2590 -128Z',
    fill: 'var(--mj-text)',
  },
  // „j” és „y”
  {
    d: 'M2888 218Q2835 218 2798 200Q2761 183 2733 152L2828 56Q2839 70 2851 75Q2862 80 2877 80Q2899 80 2914 68Q2928 54 2928 28V-486H3081V25Q3081 84 3056 127Q3031 170 2987 194Q2944 218 2888 218ZM3006 -553Q2970 -553 2947 -577Q2923 -602 2923 -637Q2923 -672 2947 -697Q2970 -721 3006 -721Q3042 -721 3065 -697Q3088 -672 3088 -637Q3088 -602 3065 -577Q3042 -553 3006 -553ZM4192 2 3993 -486H4157L4284 -98H4224L4354 -486H4518L4310 2ZM4067 205 4213 -110 4310 2 4224 205Z',
    fill: 'var(--mj-brand-green)',
  },
  // az „o”: az indexív, a mutató és a nap
  { d: 'M3340 -58A303 303 0 0 1 3255 -319', stroke: 'var(--mj-index-0)', width: 110 },
  { d: 'M3255 -319A303 303 0 0 1 3416 -542', stroke: 'var(--mj-index-25)', width: 110 },
  { d: 'M3416 -542A303 303 0 0 1 3691 -542', stroke: 'var(--mj-brand-gauge-mid)', width: 110 },
  { d: 'M3691 -542A303 303 0 0 1 3853 -319', stroke: 'var(--mj-index-75)', width: 110 },
  { d: 'M3853 -319A303 303 0 0 1 3768 -58', stroke: 'var(--mj-brand-gauge-end)', width: 110 },
  { d: 'M3554 -272L3736 -338', stroke: 'var(--mj-text)', width: 62, round: true },
  { d: 'M3485 -272a69 69 0 1 0 138 0a69 69 0 1 0 -138 0', fill: 'var(--mj-brand-sun)' },
];

/**
 * A "meteojoy" betűlogó: a "joy" o-ja az indexív (az app 0–100-as skálája), mutatóval, a tengely a nap.
 * Outfit 700, görbékké alakítva, így nem kell betűtípust tölteni. A színek tokenekből jönnek,
 * ezért a kézi témaváltást is követi (egy <img>-be tett SVG ezt nem látná).
 */
@Component({
  selector: 'mj-logo',
  template: `
    <svg [attr.viewBox]="viewBox" role="img" [attr.aria-label]="label()">
      @for (shape of shapes; track shape.d) {
        <path
          [attr.d]="shape.d"
          [attr.stroke-width]="shape.width"
          [attr.stroke-linecap]="shape.round ? 'round' : null"
          [style.fill]="shape.fill ?? 'none'"
          [style.stroke]="shape.stroke"
        />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    svg {
      display: block;
      height: 100%;
      width: auto;
      max-width: 100%;
    }
  `,
})
export class Logo {
  readonly label = input.required<string>();
  protected readonly shapes = LOGO_SHAPES;
  protected readonly viewBox = `${LOGO_BOX.x} ${LOGO_BOX.y} ${LOGO_BOX.width} ${LOGO_BOX.height}`;
}
