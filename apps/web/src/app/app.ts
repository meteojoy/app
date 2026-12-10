import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Logo } from './core/brand/logo';

@Component({
  selector: 'mj-root',
  imports: [RouterOutlet, TranslocoDirective, Logo],
  template: `
    <ng-container *transloco="let t">
      <header class="bar">
        <mj-logo class="brand" [label]="t('app.name')" />
      </header>
      <main>
        <router-outlet />
      </main>
    </ng-container>
  `,
  styleUrl: './app.scss',
})
export class App {}
