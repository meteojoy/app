import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';

@Component({
  selector: 'twom-root',
  imports: [RouterOutlet, TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <header class="bar">
        <span class="brand">{{ t('app.name') }}</span>
      </header>
      <main>
        <router-outlet />
      </main>
    </ng-container>
  `,
  styleUrl: './app.scss',
})
export class App {}
