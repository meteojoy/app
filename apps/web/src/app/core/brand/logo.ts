import { Component, input } from '@angular/core';
import logo from './logo.json';

interface LogoShape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  round?: boolean;
}

/** A logó rajzterülete a betűtípus egységeiben. */
export const LOGO_BOX = logo.box;

/**
 * A logó alakzatai adatként: a fejléc SVG-je és a megosztott kártya vászna is ebből rajzol. Azért
 * JSON, mert a beágyazható kép (worker/picture.ts) és a pipeline heti képe is ezt a fájlt olvassa.
 */
export const LOGO_SHAPES: readonly LogoShape[] = logo.shapes;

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
