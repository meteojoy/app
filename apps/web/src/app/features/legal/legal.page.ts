import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, input, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { MapHost, type MapPanel } from '../map/map-host';
import { allSources } from '../map/sources';

type Doc = 'terms' | 'privacy';

/**
 * Felhasználási feltételek (az adatforrásokkal) és adatkezelési tájékoztató a látogató nyelvén. A
 * szöveg külön fordítási fájl (`public/i18n/{doc}/{lang}.json`), csak a panel megnyitásakor
 * töltődik le.
 */
@Component({
  selector: 'mj-legal-page',
  imports: [NgTemplateOutlet, RouterLink, TranslocoDirective],
  template: `
    <ng-container *transloco="let t; scope: doc()">
      <header>
        <h2 #heading tabindex="-1">{{ t(doc() + '.title') }}</h2>
        <a
          class="close"
          routerLink="/"
          [queryParamsHandling]="'preserve'"
          [attr.aria-label]="t('legal.close')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </a>
      </header>
      <!-- görgethető, ezért billentyűzettel is elérhető -->
      <div class="body" tabindex="0">
        <a class="other" [routerLink]="'/' + other()" [queryParamsHandling]="'preserve'">{{
          t('legal.' + other())
        }}</a>
        <!-- valódi hivatkozás, nem útvonal: az oldalt a Worker adja (worker/) -->
        <a class="other" [href]="'/' + map.lang() + '/'">{{ t('app.rangePages') }}</a>
        @if (doc() === 'terms') {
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
        }
        <p class="lead">{{ t(doc() + '.effective') }}</p>
        @for (section of t(doc() + '.sections'); track $index) {
          <section>
            <h3>{{ section.title }}</h3>
            @for (block of section.blocks; track $index) {
              @if (block.items) {
                <ul>
                  @for (item of block.items; track $index) {
                    <li>
                      <ng-container *ngTemplateOutlet="line; context: { $implicit: item }" />
                    </li>
                  }
                </ul>
              } @else {
                <p><ng-container *ngTemplateOutlet="line; context: { $implicit: block }" /></p>
              }
            }
          </section>
        }
      </div>
    </ng-container>
    <ng-template #line let-line>
      @if (line.strong) {
        <strong>{{ line.strong }}</strong>
      }
      {{ line.text }}
    </ng-template>
  `,
  styleUrls: ['../../core/ui/panel.scss', './legal.page.scss'],
})
export default class LegalPage implements MapPanel {
  /** Az útvonal adata (`app.routes.ts`). */
  readonly doc = input.required<Doc>();
  protected readonly other = computed<Doc>(() => (this.doc() === 'terms' ? 'privacy' : 'terms'));
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly sources = viewChild<ElementRef<HTMLDetailsElement>>('sources');
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment);
  protected readonly map = inject(MapHost);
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
