import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type IsActiveMatchOptions, Router, RouterOutlet, isActive } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { SignInMethods } from './core/account/account';
import { Logo } from './core/brand/logo';
import { LANGS } from './core/i18n/i18n';

const PANEL: IsActiveMatchOptions = {
  paths: 'subset',
  queryParams: 'ignored',
  matrixParams: 'ignored',
  fragment: 'ignored',
};

@Component({
  selector: 'mj-root',
  imports: [RouterOutlet, TranslocoDirective, Logo],
  template: `
    <ng-container *transloco="let t">
      <header class="bar">
        <mj-logo class="brand" [label]="t('app.name')" />
        <button
          type="button"
          class="tool lang"
          [attr.lang]="otherLang()"
          [attr.aria-label]="t('app.switchLang')"
          (click)="switchLang()"
        >
          {{ otherLang() }}
        </button>
        <!-- a panelek ki-be: a térkép állapota (URL-paraméterei) marad -->
        @if (accounts().length) {
          <button
            type="button"
            class="tool"
            [attr.aria-label]="t('account.open')"
            [attr.aria-pressed]="account()"
            (click)="toggle('/account', account())"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.4-8 5.4V21h16v-1.6c0-3-3.6-5.4-8-5.4z"
              />
            </svg>
          </button>
        }
        <button
          type="button"
          class="tool"
          [attr.aria-label]="t('trips.title')"
          [attr.aria-pressed]="trips()"
          (click)="toggle('/nearby', trips())"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M1.5 19 9 6.5l3.7 6.2L14.8 9.5 22.5 19z" />
          </svg>
        </button>
        <button
          type="button"
          class="tool"
          [attr.aria-label]="t('legal.open')"
          [attr.aria-pressed]="legal()"
          (click)="toggle('/terms', legal())"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v2h2V7zm0 4v6h2v-6z"
            />
          </svg>
        </button>
      </header>
      <main>
        <router-outlet />
      </main>
    </ng-container>
  `,
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$);
  /** ponytail: két nyelv van, ezért kapcsoló; a harmadiknál lista kell */
  protected readonly otherLang = computed(() => LANGS.find((lang) => lang !== this.lang())!);
  protected readonly accounts = inject(SignInMethods).list;
  protected readonly account = isActive('/account', this.router, PANEL);
  private readonly nearby = isActive('/nearby', this.router, PANEL);
  private readonly fly = isActive('/trips', this.router, PANEL);
  /** A „Hova menjek?” panel, bármelyik füle. */
  protected readonly trips = computed(() => this.nearby() || this.fly());
  private readonly terms = isActive('/terms', this.router, PANEL);
  private readonly privacy = isActive('/privacy', this.router, PANEL);
  protected readonly legal = computed(() => this.terms() || this.privacy());

  /** Előbb a szövegek töltődnek le, hogy a nyelvre figyelő számítások már a fordítást kapják. */
  protected switchLang(): void {
    const lang = this.otherLang();
    this.transloco.load(lang).subscribe(() => this.transloco.setActiveLang(lang));
  }

  protected toggle(path: string, open: boolean): void {
    // ha a kattintás megelőzi a futó navigációt (a térkép még töltődik), annak a paraméterei is kellenek,
    // különben elveszne a megosztott hely és nap
    const queryParams = this.router.currentNavigation()?.extractedUrl.queryParams;
    void this.router.navigate([open ? '/' : path], { queryParams, queryParamsHandling: 'merge' });
  }
}
