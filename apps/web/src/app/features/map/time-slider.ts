import { Component, computed, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

/** Időcsúszka: húzás közben folytonos (a térkép áttűnik), elengedéskor a legközelebbi kockára ugrik. */
@Component({
  selector: 'twom-time-slider',
  imports: [TranslocoDirective],
  template: `
    <div class="slider" *transloco="let t; prefix: 'map'">
      <button
        type="button"
        class="play"
        [attr.aria-label]="playing() ? t('pause') : t('play')"
        (click)="playing.set(!playing())"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          @if (playing()) {
            <path d="M7 5h3v14H7zM14 5h3v14h-3z" />
          } @else {
            <path d="M8 5v14l11-7z" />
          }
        </svg>
      </button>
      <input
        type="range"
        min="0"
        step="any"
        [max]="labels().length - 1"
        [value]="position()"
        [attr.aria-label]="t('time')"
        [attr.aria-valuetext]="current()"
        (input)="onInput($event)"
        (change)="snap()"
      />
      <output>{{ current() }}</output>
    </div>
  `,
  styles: `
    .slider {
      display: grid;
      grid-template-columns: var(--twom-touch-target) 1fr;
      grid-template-rows: auto auto;
      align-items: center;
      column-gap: var(--twom-space-2);
    }
    .play {
      grid-row: span 2;
      inline-size: var(--twom-touch-target);
      block-size: var(--twom-touch-target);
      border: 0;
      border-radius: var(--twom-radius-full);
      background: var(--twom-accent);
      color: var(--twom-surface-raised);
      cursor: pointer;
    }
    svg {
      inline-size: 60%;
      block-size: 60%;
      fill: currentColor;
    }
    input {
      inline-size: 100%;
      min-block-size: var(--twom-touch-target);
      accent-color: var(--twom-accent);
      margin: 0;
    }
    output {
      font: var(--twom-font-title);
    }
  `,
})
export class TimeSlider {
  readonly labels = input.required<readonly string[]>();
  readonly position = model.required<number>();
  readonly playing = model(false);

  protected readonly current = computed(() => this.labels()[Math.round(this.position())] ?? '');

  protected onInput(event: Event): void {
    this.playing.set(false);
    this.position.set((event.target as HTMLInputElement).valueAsNumber);
  }

  protected snap(): void {
    this.position.set(Math.round(this.position()));
  }
}
