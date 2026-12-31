import { DestroyRef, Service, computed, inject, signal } from '@angular/core';
import { localDay } from './local-day';

const TICK_MS = 60_000;

/** A pontos idő jelként: a `computed`-ban olvasott `Date.now()` befagyna, amíg más nem változik. */
@Service()
export class Clock {
  private readonly time = signal(Date.now());
  readonly now = this.time.asReadonly();
  /** A mai helyi nap (`YYYY-MM-DD`). */
  readonly today = computed(() => localDay(this.now()));

  constructor() {
    const tick = () => this.time.set(Date.now());
    const id = setInterval(tick, TICK_MS);
    // a háttérben lévő lap időzítőjét a böngésző leállíthatja: visszatéréskor azonnal frissül
    document.addEventListener('visibilitychange', tick);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    });
  }
}
