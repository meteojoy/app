import { Component, computed, input, model } from '@angular/core';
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
        @for (layer of switches(); track layer.id) {
          <label>
            <input type="checkbox" [checked]="visible().has(layer.id)" (change)="toggle(layer)" />
            {{ t(layer.label) }}
          </label>
        }
        @if (raws().length) {
          <label class="raw">
            {{ t('raw') }}
            <select (change)="pickRaw($any($event.target).value)">
              <option value="" [selected]="!rawShown()">{{ t('none') }}</option>
              @for (layer of raws(); track layer.id) {
                <option [value]="layer.id" [selected]="visible().has(layer.id)">
                  {{ t(layer.label) }}
                </option>
              }
            </select>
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
    /* a felirat a lista fölött: egymás mellett telefonon nem férnének el */
    .raw {
      flex-direction: column;
      align-items: stretch;
      gap: var(--mj-space-1);
      padding-block: var(--mj-space-2);
    }
    select {
      min-block-size: var(--mj-touch-target);
      padding-inline: var(--mj-space-2);
      border: 1px solid var(--mj-text-muted);
      border-radius: var(--mj-radius-s);
      background: var(--mj-surface-raised);
      color: inherit;
      font: inherit;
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

  protected readonly switches = computed(() => this.layers().filter((l) => !l.raw));
  protected readonly raws = computed(() => this.layers().filter((l) => l.raw));
  protected readonly rawShown = computed(() => this.raws().some((l) => this.visible().has(l.id)));

  protected toggle({ id, replacesIndex }: MapLayerOption): void {
    const next = replacesIndex ? this.withIndex() : new Set(this.visible());
    if (this.visible().has(id)) next.delete(id);
    else next.add(id);
    this.visible.set(next);
  }

  /** Nyers időjárás az index helyett; az üres érték visszahozza az indexet. */
  protected pickRaw(id: string): void {
    const next = this.withIndex();
    if (id) next.add(id);
    this.visible.set(next);
  }

  /** A látható rétegek az index helyett kapcsolhatók nélkül: azokból egyszerre egy lehet. */
  private withIndex(): Set<string> {
    const replacing = new Set(this.layers().flatMap((l) => (l.replacesIndex ? [l.id] : [])));
    return new Set([...this.visible()].filter((id) => !replacing.has(id)));
  }
}
