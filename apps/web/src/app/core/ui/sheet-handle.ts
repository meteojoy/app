import { Component, input, output } from '@angular/core';

const SWIPE_PX = 24; // ennél nagyobb függőleges húzás lapméret-váltás, nem koppintás

/**
 * A mobil alsó lapok fogantyúja: húzásra egy lépés fel vagy le, koppintásra (és billentyűzetről) a
 * következő méret. A méreteket a lap kezeli. Asztalon a panel nem lap, ott a fogantyú rejtve van.
 */
@Component({
  selector: 'mj-sheet-handle',
  template: `
    <button
      type="button"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="expanded()"
      (pointerdown)="grab($event)"
      (pointerup)="release($event)"
      (click)="tap()"
    ></button>
  `,
  styles: `
    @use '../../../styles/breakpoints' as *;

    :host {
      display: block;
      flex: none;
    }
    /* vékony csík, körülötte teljes szélességű érintési felület */
    button {
      display: block;
      inline-size: 100%;
      block-size: var(--mj-space-6);
      padding: 0;
      border: 0;
      background: none;
      cursor: grab;
      touch-action: none; /* a húzás a lapé, nem a görgetésé */
    }
    button::before {
      content: '';
      display: block;
      inline-size: var(--mj-space-8);
      block-size: var(--mj-space-1);
      margin-inline: auto;
      border-radius: var(--mj-radius-full);
      background: var(--mj-text-muted);
    }
    @media #{$desktop} {
      :host {
        display: none;
      }
    }
  `,
})
export class SheetHandle {
  readonly label = input.required<string>();
  readonly expanded = input.required<boolean>();
  /** Húzás: 1 felfelé (nagyobb), -1 lefelé (kisebb). */
  readonly stepped = output<1 | -1>();
  readonly tapped = output();

  private dragFrom?: number;
  private dragged = false;

  protected grab(event: PointerEvent): void {
    this.dragged = false;
    this.dragFrom = event.clientY;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  }

  protected release(event: PointerEvent): void {
    if (this.dragFrom === undefined) return;
    const dy = event.clientY - this.dragFrom;
    this.dragFrom = undefined;
    if (Math.abs(dy) < SWIPE_PX) return;
    this.dragged = true;
    this.stepped.emit(dy < 0 ? 1 : -1);
  }

  protected tap(): void {
    // a húzás végén érkező kattintás nem lép tovább
    if (!this.dragged) this.tapped.emit();
    this.dragged = false;
  }
}
