import { Component, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import type { MapLayerOption } from './map-layers';

/** Rétegválasztó natív `<details>`-szel: billentyűzettel és képernyőolvasóval JS nélkül is kezelhető. */
@Component({
  selector: 'mj-layer-selector',
  imports: [TranslocoDirective],
  template: `
    <details *transloco="let t; prefix: 'map.layers'">
      <summary>{{ t('title') }}</summary>
      <fieldset>
        <legend class="visually-hidden">{{ t('title') }}</legend>
        @for (layer of layers(); track layer.id) {
          <label>
            <input type="checkbox" [checked]="visible().has(layer.id)" (change)="toggle(layer)" />
            {{ t(layer.label) }}
          </label>
        }
      </fieldset>
    </details>
  `,
  styles: `
    summary {
      display: flex;
      align-items: center;
      min-block-size: var(--mj-touch-target);
      padding-inline: var(--mj-space-3);
      border: 1px solid var(--mj-text-muted);
      border-radius: var(--mj-radius-s);
      cursor: pointer;
    }
    /* a kártyához igazodik, nem a gombhoz: mobilon a gomb a bal szélre is kerülhet */
    fieldset {
      position: absolute;
      inset-block-start: calc(100% + var(--mj-space-1));
      inset-inline-end: 0;
      z-index: 1;
      margin: 0;
      padding: var(--mj-space-2) var(--mj-space-3);
      border: 0;
      border-radius: var(--mj-radius-m);
      background: var(--mj-glass);
      backdrop-filter: var(--mj-glass-filter);
      box-shadow: var(--mj-shadow-1);
    }
    label {
      display: flex;
      align-items: center;
      gap: var(--mj-space-2);
      min-block-size: var(--mj-touch-target);
      white-space: nowrap;
    }
    input {
      inline-size: 1.25rem;
      block-size: 1.25rem;
      accent-color: var(--mj-accent);
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class LayerSelector {
  readonly layers = input.required<readonly MapLayerOption[]>();
  readonly visible = model.required<ReadonlySet<string>>();

  protected toggle({ id, replacesIndex }: MapLayerOption): void {
    const next = new Set(this.visible());
    if (!next.delete(id)) {
      if (replacesIndex) for (const l of this.layers()) if (l.replacesIndex) next.delete(l.id);
      next.add(id);
    }
    this.visible.set(next);
  }
}
