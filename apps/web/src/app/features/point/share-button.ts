import {
  Component,
  DestroyRef,
  type ElementRef,
  type Resource,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Manifest } from '@meteojoy/contracts';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import type { PeakSeries } from '../../core/data/peaks';
import type { PointSeries } from '../../core/data/points';
import type { IndexLayer } from '../map/frames';
import type { LatLon } from './point-panel';

interface Preview {
  url: string;
  alt: string;
  /** A kép és a térkép címe együtt, ahogy a rendszer megosztója kapja. */
  data: { files: [File]; title: string; url: string };
  /** A böngésző képet is át tud adni a rendszer megosztójának. */
  shareable: boolean;
}

/**
 * A pont időjáráskártyája képként: előnézet, megosztás a rendszer megosztójával, letöltés és a link
 * másolása. A kép a böngészőben készül, még a megosztás gomb előtt, mert a megosztó csak
 * közvetlenül a koppintásból nyílik meg.
 */
@Component({
  selector: 'mj-share-button',
  imports: [TranslocoDirective],
  host: { '(keydown.escape)': 'keepPoint($event)' },
  template: `
    <ng-container *transloco="let t; prefix: 'map.share'">
      <button type="button" class="action" [attr.aria-haspopup]="'dialog'" (click)="open()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8" />
        </svg>
        {{ t('open') }}
      </button>
      <dialog #dialog [attr.closedby]="'any'" [attr.aria-label]="t('title')" (close)="discard()">
        <header>
          <strong>{{ t('title') }}</strong>
          <button type="button" class="close" [attr.aria-label]="t('close')" (click)="close()">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        @if (preview(); as preview) {
          <img [src]="preview.url" [alt]="preview.alt" />
          <div class="actions">
            @if (preview.shareable) {
              <button type="button" class="action main" (click)="share(preview)">
                {{ t('open') }}
              </button>
            }
            <a class="action" [href]="preview.url" [download]="preview.data.files[0].name">{{
              t('download')
            }}</a>
            <button type="button" class="action" (click)="copy(preview)">{{ t('copy') }}</button>
          </div>
        }
        <p role="status">
          @if (status(); as status) {
            {{ t(status) }}
          }
        </p>
      </dialog>
    </ng-container>
  `,
  styles: `
    :host {
      display: grid;
    }
    .action {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--mj-space-2);
      min-block-size: var(--mj-touch-target);
      padding-inline: var(--mj-space-2);
      border: 1px solid var(--mj-accent);
      border-radius: var(--mj-radius-s);
      background: none;
      color: var(--mj-accent);
      font: var(--mj-font-body);
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
    }
    .main {
      background: var(--mj-accent);
      color: var(--mj-surface-raised);
    }
    svg {
      display: block;
      inline-size: 1.25rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    dialog {
      inline-size: min(24rem, 100vw - 2 * var(--mj-space-4));
      max-block-size: calc(100dvh - 2 * var(--mj-space-4));
      padding: var(--mj-space-3);
      border: 0;
      border-radius: var(--mj-radius-m);
      background: var(--mj-surface-raised);
      box-shadow: var(--mj-shadow-1);
      color: var(--mj-text);
      font: var(--mj-font-body);
    }
    dialog[open] {
      display: grid;
      gap: var(--mj-space-2);
    }
    dialog::backdrop {
      background: var(--mj-glass-drop);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-block: calc(-1 * var(--mj-space-2));
    }
    p {
      margin: 0;
    }
    strong {
      font: var(--mj-font-title);
    }
    p {
      min-block-size: 1.4em;
      color: var(--mj-text-muted);
      font: var(--mj-font-small);
    }
    .close {
      display: grid;
      place-items: center;
      inline-size: var(--mj-touch-target);
      block-size: var(--mj-touch-target);
      margin-inline-end: calc(-1 * var(--mj-space-2));
      padding: 0;
      border: 0;
      background: none;
      color: var(--mj-text);
      cursor: pointer;
    }
    /* a gombok kis képernyőn is görgetés nélkül látszanak */
    img {
      justify-self: center;
      max-inline-size: 100%;
      max-block-size: calc(100dvh - 18rem);
      border: 1px solid var(--mj-chart-grid);
      border-radius: var(--mj-radius-s);
    }
    .actions {
      display: grid;
      gap: var(--mj-space-2);
    }
  `,
})
export class ShareButton {
  readonly manifest = input.required<Manifest>();
  readonly point = input.required<LatLon>();
  readonly series = input.required<Resource<PointSeries | null | undefined>>();
  readonly peak = input.required<Resource<PeakSeries | null | undefined>>();
  readonly frame = input.required<IndexLayer>();
  readonly activity = input.required<string>();
  readonly activities = input.required<readonly { id: string; name: string }[]>();
  readonly lang = input.required<string>();

  protected readonly preview = signal<Preview | null>(null);
  protected readonly status = signal<'preparing' | 'copied' | 'failed' | null>(null);

  private readonly transloco = inject(TranslocoService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.discard());
  }

  protected async open(): Promise<void> {
    const series = this.series().value();
    if (!series) return;
    // A térkép állapota az URL-ben van. Ezen a címen a link előnézete a helyet és a napot írja
    // ki, a megnyitót pedig a Worker azonnal a térképre viszi (docs/adr/0019).
    const link = `${location.origin}/${this.lang()}/map${location.search}`;
    this.status.set('preparing');
    this.dialog().nativeElement.showModal();
    try {
      const { drawCard, shareCard } = await import('./share-card');
      const id = this.activity();
      const peak = this.peak();
      const card = shareCard(
        {
          manifest: this.manifest(),
          point: this.point(),
          series,
          peak: (peak.hasValue() && peak.value()) || null,
          frame: this.frame(),
          activity: this.activities().find((a) => a.id === id) ?? { id, name: id },
        },
        this.lang(),
        (key, params) => this.transloco.translate(`map.${key}`, params),
      );
      if (!card) throw new Error('No forecast for this day');
      const file = new File([await drawCard(card)], `meteojoy-${card.day}.png`, {
        type: 'image/png',
      });
      if (!this.dialog().nativeElement.open) return; // közben bezárták
      const data: Preview['data'] = { files: [file], title: card.alt, url: link };
      this.discard();
      this.preview.set({
        url: URL.createObjectURL(file),
        alt: card.alt,
        data,
        shareable: !!navigator.canShare?.(data),
      });
    } catch (error) {
      console.error(error);
      this.status.set('failed');
    }
  }

  protected async share({ data }: Preview): Promise<void> {
    try {
      await navigator.share(data);
    } catch (error) {
      // a felhasználó meggondolta magát: ez nem hiba
      if ((error as DOMException).name !== 'AbortError') this.status.set('failed');
    }
  }

  protected async copy({ data }: Preview): Promise<void> {
    try {
      await navigator.clipboard.writeText(data.url);
      this.status.set('copied');
    } catch {
      this.status.set('failed');
    }
  }

  /** Az Escape csak a párbeszédablakot zárja, a pont buborékát nem. */
  protected keepPoint(event: Event): void {
    if (this.dialog().nativeElement.open) event.stopPropagation();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** Bezáráskor a kép memóriája felszabadul. */
  protected discard(): void {
    const preview = this.preview();
    if (preview) URL.revokeObjectURL(preview.url);
    this.preview.set(null);
    this.status.set(null);
  }
}
