import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { MapPanel } from '../map/map-host';

/**
 * Felhasználási feltételek a látogató nyelvén. A szöveg külön fordítási fájl
 * (`public/i18n/terms/{lang}.json`), csak a panel megnyitásakor töltődik le.
 */
@Component({
  selector: 'mj-terms-page',
  imports: [RouterLink, TranslocoDirective],
  template: `
    <header>
      <h2 #heading tabindex="-1" *transloco="let t; scope: 'terms'">{{ t('terms.title') }}</h2>
      <a
        *transloco="let t; scope: 'terms'"
        class="close"
        routerLink="/"
        [queryParamsHandling]="'preserve'"
        [attr.aria-label]="t('terms.close')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </a>
    </header>
    <!-- görgethető, ezért billentyűzettel is elérhető -->
    <div class="body" tabindex="0" *transloco="let t; scope: 'terms'">
      <p class="lead">{{ t('terms.effective') }}</p>
      @for (section of t('terms.sections'); track $index) {
        <section>
          <h3>{{ section.title }}</h3>
          @if (section.key) {
            <p>
              <strong>{{ section.key }}</strong>
            </p>
          }
          @for (text of section.text; track $index) {
            <p>{{ text }}</p>
          }
          @if (section.items) {
            <ul>
              @for (item of section.items; track $index) {
                <li>{{ item }}</li>
              }
            </ul>
          }
        </section>
      }
    </div>
  `,
  styleUrls: ['../../core/ui/panel.scss', './terms.page.scss'],
})
export default class TermsPage implements MapPanel {
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    // a cím a szöveg letöltése után jelenik meg, a fókusz megvárja
    effect(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
  }
}
