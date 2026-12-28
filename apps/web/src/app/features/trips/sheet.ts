import { signal } from '@angular/core';

const SIZES = ['peek', 'half', 'full'] as const;

/** Mobilon az alsó lap mérete: csík, fél, teljes; asztalon nincs szerepe. */
export class Sheet {
  readonly size = signal<(typeof SIZES)[number]>('half');

  /** A fogantyú húzására egy lépés, a két végén megáll. */
  step(by: 1 | -1): void {
    const i = SIZES.indexOf(this.size()) + by;
    this.size.set(SIZES[Math.min(Math.max(i, 0), SIZES.length - 1)]!);
  }

  cycle(): void {
    this.size.set(SIZES[(SIZES.indexOf(this.size()) + 1) % SIZES.length]!);
  }
}
