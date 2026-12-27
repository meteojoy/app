import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

const TIMEOUT_MS = 10_000;
const MAX_AGE_MS = 5 * 60_000;
const MESSAGE_MS = 6_000;

/**
 * Saját helyzet: a böngésző engedélyével a pont a felhasználó helyére kerül. A hely két tizedesre
 * (~1 km) kerekítve megy tovább: a 0,1°-os előrejelzéshez elég, és a megosztott link nem árulja el
 * a pontos címet.
 */
@Component({
  selector: 'mj-locate-button',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t; prefix: 'map.locate'">
      <button
        type="button"
        [attr.aria-label]="t('label')"
        [attr.title]="t('label')"
        [attr.aria-busy]="busy()"
        (click)="locate()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="6" />
          <circle class="dot" cx="12" cy="12" r="1.5" />
          <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
        </svg>
      </button>
      <p role="status" [class.shown]="error()">
        @if (error(); as error) {
          {{ t(error) }}
        }
      </p>
    </ng-container>
  `,
  styles: `
    button {
      display: grid;
      place-items: center;
      inline-size: var(--mj-touch-target);
      block-size: var(--mj-touch-target);
      padding: 0;
      border: 1px solid transparent; /* a szélét az üveg pereme rajzolja; nagy kontrasztú módban látszik */
      border-radius: var(--mj-radius-m);
      background: var(--mj-glass);
      backdrop-filter: var(--mj-glass-filter);
      box-shadow: var(--mj-shadow-1);
      color: var(--mj-text);
      cursor: pointer;
    }
    button[aria-busy='true'] {
      box-shadow: var(--mj-shadow-pressed);
      color: var(--mj-text-muted);
      cursor: progress;
    }
    svg {
      inline-size: 1.25rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    .dot {
      fill: currentColor;
      stroke: none;
    }
    p {
      margin: 0;
    }
    /* a keresősor alatt, a teljes szélességében (a szülő pozicionált) */
    .shown {
      position: absolute;
      inset-block-start: calc(100% + var(--mj-space-1));
      inset-inline: 0;
      z-index: 1;
      padding: var(--mj-space-2) var(--mj-space-3);
      border-radius: var(--mj-radius-m);
      background: var(--mj-surface-raised);
      box-shadow: var(--mj-shadow-1);
      color: var(--mj-text);
      font: var(--mj-font-small);
    }
  `,
})
export class LocateButton {
  readonly located = output<{ lat: number; lon: number }>();

  protected readonly busy = signal(false);
  /** A hibaüzenet fordítási kulcsa. */
  protected readonly error = signal<'denied' | 'unavailable' | undefined>(undefined);
  private timer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.timer);
    });
  }

  protected locate(): void {
    if (this.busy()) return;
    this.busy.set(true);
    clearTimeout(this.timer);
    this.error.set(undefined);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (this.destroyed) return;
        this.busy.set(false);
        this.located.emit({ lat: round2(coords.latitude), lon: round2(coords.longitude) });
      },
      ({ code, PERMISSION_DENIED }) => {
        if (this.destroyed) return;
        this.busy.set(false);
        this.error.set(code === PERMISSION_DENIED ? 'denied' : 'unavailable');
        this.timer = setTimeout(() => this.error.set(undefined), MESSAGE_MS);
      },
      { timeout: TIMEOUT_MS, maximumAge: MAX_AGE_MS },
    );
  }
}

const round2 = (x: number) => Math.round(x * 100) / 100;
