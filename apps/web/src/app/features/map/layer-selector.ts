import { Component, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import type { MapLayerOption } from './map-layers';

/** Rétegválasztó natív `<details>`-szel: billentyűzettel és képernyőolvasóval JS nélkül is kezelhető. */
@Component({
  selector: 'twom-layer-selector',
  imports: [TranslocoDirective],
  template: `
    <details *transloco="let t; prefix: 'map.layers'">
      <summary>{{ t('title') }}</summary>
      <fieldset>
        <legend class="visually-hidden">{{ t('title') }}</legend>
        @for (layer of layers(); track layer.id) {
          <label>
            <input
              type="checkbox"
              [checked]="visible().has(layer.id)"
              (change)="toggle(layer.id)"
            />
            {{ t(layer.label) }}
          </label>
        }
      </fieldset>
    </details>
  `,
  styles: `
    details {
      position: relative;
    }
    summary {
      display: flex;
      align-items: center;
      min-block-size: var(--twom-touch-target);
      padding-inline: var(--twom-space-3);
      border: 1px solid var(--twom-text-muted);
      border-radius: var(--twom-radius-s);
      cursor: pointer;
    }
    fieldset {
      position: absolute;
      inset-block-start: calc(100% + var(--twom-space-1));
      inset-inline-end: 0;
      z-index: 1;
      margin: 0;
      padding: var(--twom-space-2) var(--twom-space-3);
      border: 0;
      border-radius: var(--twom-radius-s);
      background: var(--twom-surface-raised);
      box-shadow: var(--twom-shadow-1);
    }
    label {
      display: flex;
      align-items: center;
      gap: var(--twom-space-2);
      min-block-size: var(--twom-touch-target);
      white-space: nowrap;
    }
    input {
      inline-size: 1.25rem;
      block-size: 1.25rem;
      accent-color: var(--twom-accent);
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

  protected toggle(id: string): void {
    const next = new Set(this.visible());
    if (!next.delete(id)) next.add(id);
    this.visible.set(next);
  }
}
