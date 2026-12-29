import { Component, type Signal, computed, inject } from '@angular/core';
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

type MenuItem = { label: string; icon: string } & (
  { path: string; open: Signal<boolean> } | { path?: undefined; page: string }
);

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
        <!-- natív popover: Escre és mellékattintásra magától zár; a pontok gombja is bezárja -->
        <button
          type="button"
          class="tool"
          popovertarget="mj-menu"
          [attr.aria-label]="t('app.menu')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 5.5h18v2H3zm0 5.5h18v2H3zm0 5.5h18v2H3z" />
          </svg>
        </button>
        <nav id="mj-menu" popover class="menu" [attr.aria-label]="t('app.menu')">
          @for (item of menu; track item.label) {
            @if (item.path !== undefined) {
              <button
                type="button"
                popovertarget="mj-menu"
                popovertargetaction="hide"
                [attr.aria-pressed]="item.open()"
                (click)="toggle(item.path, item.open())"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="item.icon" /></svg>
                {{ t(item.label) }}
              </button>
            } @else {
              <!-- valódi hivatkozás, nem útvonal: ezt az oldalt a Worker adja (worker/) -->
              <a [href]="'/' + lang() + item.page">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="item.icon" /></svg>
                {{ t(item.label) }}
              </a>
            }
          }
        </nav>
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
  protected readonly lang = toSignal(this.transloco.langChanges$);
  /** ponytail: két nyelv van, ezért kapcsoló; a harmadiknál lista kell */
  protected readonly otherLang = computed(() => LANGS.find((lang) => lang !== this.lang())!);
  protected readonly accounts = inject(SignInMethods).list;
  protected readonly account = isActive('/account', this.router, PANEL);
  private readonly nearby = isActive('/nearby', this.router, PANEL);
  private readonly fly = isActive('/trips', this.router, PANEL);
  private readonly favorites = isActive('/favorites', this.router, PANEL);
  private readonly extremes = isActive('/extremes', this.router, PANEL);
  private readonly terms = isActive('/terms', this.router, PANEL);
  private readonly privacy = isActive('/privacy', this.router, PANEL);
  /** A menü pontjai: vagy panelt nyitnak (`open`: nyitva van, bármelyik füle vagy párja), vagy a
   * Worker `/{nyelv}` alatti oldalára visznek. */
  protected readonly menu: readonly MenuItem[] = [
    {
      path: '/nearby',
      open: computed(() => this.nearby() || this.fly()),
      label: 'trips.title',
      icon: 'M1.5 19 9 6.5l3.7 6.2L14.8 9.5 22.5 19z',
    },
    {
      path: '/favorites',
      open: this.favorites,
      label: 'favorites.title',
      icon: 'M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6-4.8-4.6 6.6-.9z',
    },
    {
      path: '/extremes',
      open: this.extremes,
      label: 'extremes.open',
      icon: 'M9 3h6v18H9zM2 10h6v11H2zM16 13h6v8h-6z',
    },
    {
      page: '/',
      label: 'app.rangePages',
      icon: 'M3 4h18v16H3zm2 2v3h14V6zm0 5v2.5h5V11zm7 0v2.5h7V11zm-7 4.5V18h5v-2.5zm7 0V18h7v-2.5z',
    },
    {
      page: '/method',
      label: 'app.method',
      icon: 'M5 2h14v20H5zm2 2v4h10V4zm0 6v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm-8 4v2h2v-2zm4 0v2h2v-2zm4 0v6h2v-6zm-8 4v2h2v-2zm4 0v2h2v-2z',
    },
    {
      path: '/terms',
      open: computed(() => this.terms() || this.privacy()),
      label: 'legal.open',
      icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v2h2V7zm0 4v6h2v-6z',
    },
  ];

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
