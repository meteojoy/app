import { Component, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

/** Jelmagyarázat: ugyanazokból a tokenekből, mint a térkép színskála-textúrája. */
@Component({
  selector: 'twom-legend',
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
      font: var(--twom-font-title);
      font-size: 0.875rem;
    }
    .ramp {
      block-size: var(--twom-space-2);
      border-radius: var(--twom-radius-full);
      background: linear-gradient(
        to right,
        var(--twom-index-0),
        var(--twom-index-25),
        var(--twom-index-50),
        var(--twom-index-75),
        var(--twom-index-100)
      );
    }
    .ticks {
      display: flex;
      justify-content: space-between;
      font-size: 0.75rem;
      color: var(--twom-text-muted);
    }
  `,
})
export class Legend {
  readonly activity = input.required<string>();
}
