import { Component, inject } from '@angular/core';
import { Router, RouterOutlet, isActive } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Logo } from './core/brand/logo';

@Component({
  selector: 'mj-root',
  imports: [RouterOutlet, TranslocoDirective, Logo],
  template: `
    <ng-container *transloco="let t">
      <header class="bar">
        <mj-logo class="brand" [label]="t('app.name')" />
        <!-- az utazástervező ki-be: a térkép állapota (URL-paraméterei) marad -->
        <button
          type="button"
          class="trips"
          [attr.aria-label]="t('trips.open')"
          [attr.aria-pressed]="trips()"
          (click)="toggleTrips()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"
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
  protected readonly trips = isActive('/trips', this.router, {
    paths: 'subset',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  });

  protected toggleTrips(): void {
    void this.router.navigate([this.trips() ? '/' : '/trips'], {
      queryParamsHandling: 'preserve',
    });
  }
}
