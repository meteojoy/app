import { Component, type ElementRef, computed, input, model, viewChild } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { LOGO_SHAPES } from '../../core/brand/logo';

// A logó „o”-ja a logó rajzegységeiben: öt színes ív, a mutató és a napkorong a tengelyen.
const CENTER = { x: 3554, y: -272 };
const HALF = 370; // az ívek külső sugara 358
const HUB_RADIUS = 69;
const ARCS = LOGO_SHAPES.slice(2, 7);
const [NEEDLE, HUB] = LOGO_SHAPES.slice(7);
/** A logóban a mutató ebben az irányban áll (fok, fölfelé 0, jobbra pozitív). */
const NEEDLE_DRAWN_AT = 70;
/** A skála íve; alul 90°-os rés marad, ott van a szám. */
const SWEEP = 270;

/**
 * A skála értéke (0–100) a középponttól mért irányban. Az alsó résben a közelebbi vég; húzás közben
 * (`from`: az előző érték) az a vég, ahonnan a mutató jön, hogy ne ugorjon át 100-ról 0-ra.
 */
export function gaugeValue(dx: number, dy: number, from: number | null): number {
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (Math.abs(angle) > SWEEP / 2) return (from ?? 50 + angle) >= 50 ? 100 : 0;
  return Math.round(((angle + SWEEP / 2) / SWEEP) * 100);
}

/**
 * Pontszám 0-tól 100-ig egy mérőórán, amely a logó „o”-ja. Ujjal vagy egérrel a mutatót kell húzni;
 * a billentyűzetet és a képernyőolvasót a fölötte lévő láthatatlan csúszka szolgálja ki.
 * `null`, amíg nem állították be: alapérték nincs, mert az a kalibrálást torzítaná.
 */
@Component({
  selector: 'mj-rating-gauge',
  template: `
    <input
      #slider
      type="range"
      min="0"
      max="100"
      [value]="value() ?? 50"
      [attr.aria-label]="label()"
      [attr.aria-valuetext]="value() ?? unset()"
      (input)="value.set(slider.valueAsNumber)"
    />
    <svg
      #dial
      [attr.viewBox]="viewBox"
      [class.unset]="value() === null"
      aria-hidden="true"
      (pointerdown)="grab($event)"
      (pointermove)="drag($event)"
    >
      @for (arc of arcs; track arc.d) {
        <path [attr.d]="arc.d" [attr.stroke-width]="arc.width" [style.stroke]="arc.stroke" />
      }
      <path
        class="needle"
        [attr.d]="needle.d"
        [attr.stroke-width]="needle.width"
        [attr.transform]="turned()"
        [style.stroke]="needle.stroke"
      />
      <path [attr.d]="hub.d" [style.fill]="hub.fill" />
      <text [attr.x]="center.x" [attr.y]="center.y + 340">{{ value() ?? '–' }}</text>
    </svg>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      inline-size: min(100%, 14rem);
      margin-inline: auto;
    }
    input {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      margin: 0;
      opacity: 0;
      pointer-events: none;
    }
    svg {
      display: block;
      inline-size: 100%;
      border-radius: var(--mj-radius-full);
      fill: none;
      cursor: grab;
      touch-action: none; /* a mutató húzása ne görgesse a panelt */
      user-select: none;
    }
    svg:active {
      cursor: grabbing;
    }
    input:focus-visible + svg {
      outline: 3px solid var(--mj-accent);
      outline-offset: 2px;
    }
    .needle {
      stroke-linecap: round;
    }
    .unset .needle {
      opacity: 0.35;
    }
    text {
      fill: var(--mj-text);
      font: var(--mj-font-title);
      font-size: 180px; /* a logó rajzegységeiben */
      text-anchor: middle;
    }
  `,
})
export class RatingGauge implements FormValueControl<number | null> {
  readonly value = model<number | null>(null);
  readonly label = input.required<string>();
  /** A beállítatlan mérőóra felolvasott értéke. */
  readonly unset = input.required<string>();

  private readonly dial = viewChild.required<ElementRef<SVGSVGElement>>('dial');

  protected readonly center = CENTER;
  protected readonly viewBox = `${CENTER.x - HALF} ${CENTER.y - HALF} ${2 * HALF} ${2 * HALF}`;
  protected readonly arcs = ARCS;
  protected readonly needle = NEEDLE!;
  protected readonly hub = HUB!;
  protected readonly turned = computed(() => {
    const angle = ((this.value() ?? 50) / 100 - 0.5) * SWEEP;
    return `rotate(${angle - NEEDLE_DRAWN_AT} ${CENTER.x} ${CENTER.y})`;
  });

  protected grab(event: PointerEvent): void {
    this.dial().nativeElement.setPointerCapture(event.pointerId);
    this.turn(event, null);
  }

  protected drag(event: PointerEvent): void {
    if (this.dial().nativeElement.hasPointerCapture(event.pointerId))
      this.turn(event, this.value());
  }

  private turn(event: PointerEvent, from: number | null): void {
    const box = this.dial().nativeElement.getBoundingClientRect();
    const dx = event.clientX - box.left - box.width / 2;
    const dy = event.clientY - box.top - box.height / 2;
    // a tengelyen nincs irány
    if (Math.hypot(dx, dy) < (HUB_RADIUS / (2 * HALF)) * box.width) return;
    this.value.set(gaugeValue(dx, dy, from));
  }
}
