import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';

/** A „Hova menjek?” panel két füle; mindkettő saját útvonal, a térkép állapota marad. */
@Component({
  selector: 'mj-trip-tabs',
  imports: [RouterLink, TranslocoDirective],
  template: `
    <nav *transloco="let t; prefix: 'trips.tabs'" [attr.aria-label]="t('label')">
      <a
        routerLink="/nearby"
        [queryParamsHandling]="'preserve'"
        [attr.aria-current]="active() === 'near' ? 'page' : null"
        >{{ t('near') }}</a
      >
      <a
        routerLink="/trips"
        [queryParamsHandling]="'preserve'"
        [attr.aria-current]="active() === 'fly' ? 'page' : null"
        >{{ t('fly') }}</a
      >
    </nav>
  `,
  styles: `
    /* vájat, benne a kiválasztott fül kiemelkedik (mint a térkép nézetváltója) */
    nav {
      display: flex;
      border-radius: var(--mj-radius-s);
      background: var(--mj-glass);
      box-shadow: var(--mj-shadow-well);
    }
    a {
      display: grid;
      place-items: center;
      min-block-size: var(--mj-touch-target);
      padding-inline: var(--mj-space-2);
      border: 1px solid transparent; /* nagy kontrasztú módban látszik */
      border-radius: var(--mj-radius-s);
      color: var(--mj-text);
      font: var(--mj-font-small);
      text-decoration: none;
      white-space: nowrap;
    }
    a[aria-current] {
      background: var(--mj-accent);
      box-shadow: var(--mj-shadow-raised);
      color: var(--mj-surface-raised);
    }
  `,
})
export class TripTabs {
  readonly active = input.required<'near' | 'fly'>();
}
