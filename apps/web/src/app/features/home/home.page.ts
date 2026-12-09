import { Component } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

/** Ideiglenes kezdőoldal; az M2-ben a teljes képernyős térkép váltja. */
@Component({
  selector: 'twom-home-page',
  imports: [TranslocoDirective],
  template: `
    <section *transloco="let t; prefix: 'home'">
      <h1>{{ t('title') }}</h1>
      <p>{{ t('lead') }}</p>
    </section>
  `,
  styles: `
    section {
      padding: var(--twom-space-6) var(--twom-space-4);
      max-width: 40rem;
    }
    h1 {
      font: var(--twom-font-headline);
      margin: 0 0 var(--twom-space-3);
    }
    p {
      color: var(--twom-text-muted);
      margin: 0;
    }
  `,
})
export default class HomePage {}
