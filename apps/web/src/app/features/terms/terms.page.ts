import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { MapHost, type MapPanel } from '../map/map-host';
import { allSources } from '../map/sources';

/**
 * Felhasználási feltételek és adatforrások a látogató nyelvén. A szöveg külön fordítási fájl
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
      <details #sources>
        <summary>{{ t('terms.sources.title') }}</summary>
        <div class="sources">
          <p>{{ t('terms.sources.lead') }}</p>
          <ul>
            @for (source of list(); track source.url) {
              <li>
                <a [href]="source.url" target="_blank" rel="noopener">{{ source.name }}</a>
                @if (source.licenseUrl) {
                  (<a [href]="source.licenseUrl" target="_blank" rel="noopener">{{
                    source.license
                  }}</a
                  >)
                } @else {
                  ({{ source.license }})
                }
              </li>
            }
          </ul>
          <!-- az ECMWF által előírt szöveg, ezért minden nyelven az eredeti -->
          <p lang="en">{{ t('terms.sources.ecmwf') }}</p>
        </div>
      </details>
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
  private readonly sources = viewChild<ElementRef<HTMLDetailsElement>>('sources');
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment);
  private readonly map = inject(MapHost);
  protected readonly list = computed(() => allSources(this.map.manifest()?.attribution ?? []));

  constructor() {
    // a cím a szöveg letöltése után jelenik meg, a fókusz megvárja
    effect(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
    // a térkép alsó sorából érkezve a források nyitva vannak; bezárni csak a látogató zárja be
    effect(() => {
      const sources = this.sources()?.nativeElement;
      if (sources && this.fragment() === 'sources') sources.open = true;
    });
  }
}
