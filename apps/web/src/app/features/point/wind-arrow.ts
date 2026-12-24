import { Component, input } from '@angular/core';

/** A szél iránya nyílként: arra mutat, amerre a szél fúj (északi szélnél lefelé). */
@Component({
  selector: 'mj-wind-arrow',
  host: { role: 'img', '[attr.aria-label]': 'label()', '[style.rotate.deg]': 'from()' },
  template: `
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 1v10M2.5 7.5 6 11l3.5-3.5" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      inline-size: 0.75em;
      block-size: 0.75em;
    }
    svg {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class WindArrow {
  /** Ahonnan fúj, fok. */
  readonly from = input.required<number>();
  /** Az irány szövegesen (pl. „nyugati szél”). */
  readonly label = input.required<string>();
}
