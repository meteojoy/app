import { Component, computed, inject } from '@angular/core';
import { type IsActiveMatchOptions, Router, RouterOutlet, isActive } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { SignInMethods } from './core/account/account';
import { Logo } from './core/brand/logo';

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
          [attr.aria-label]="t('trips.open')"
          [attr.aria-pressed]="trips()"
          (click)="toggle('/trips', trips())"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"
            />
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
  protected readonly accounts = inject(SignInMethods).list;
  protected readonly account = isActive('/account', this.router, PANEL);
  protected readonly trips = isActive('/trips', this.router, PANEL);
  private readonly terms = isActive('/terms', this.router, PANEL);
  private readonly privacy = isActive('/privacy', this.router, PANEL);
  protected readonly legal = computed(() => this.terms() || this.privacy());

  protected toggle(path: string, open: boolean): void {
    void this.router.navigate([open ? '/' : path], { queryParamsHandling: 'preserve' });
  }
}
