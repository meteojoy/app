import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { localDayBounds } from '../../core/time/local-day';
import type { ModelDay } from './point-view';

/** Ekkora eltéréstől más az index szöveges értékelése is (`verdict`: 20 pontonként egy). */
const FAR_APART = 20;

/** A modellek neve: tulajdonnév, minden nyelven ugyanaz. */
const NAMES: Record<string, string> = { 'icon-eu': 'ICON-EU', ifs: 'ECMWF IFS' };

/**
 * Két modell egymás mellett (tudományos mód): a nap indexe és fő változói a térkép modelljéből és a
 * másikból, az eltéréssel.
 */
@Component({
  selector: 'mj-model-comparison',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t; prefix: 'map'">
      <table>
        <caption>
          <strong>{{ t('models.title') }}</strong>
          <span>{{ view().day }}</span>
        </caption>
        <thead>
          <tr>
            <td></td>
            <th scope="col">{{ view().shown }}</th>
            <th scope="col">{{ view().other }}</th>
            <th scope="col">{{ t('models.difference') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of view().rows; track row.id) {
            <tr [class.index]="row.id === 'index'">
              <th scope="row">
                {{ t(row.id === 'index' ? 'breakdown.index' : 'legend.day.' + row.id) }}
                @if (row.unit) {
                  <small>{{ row.unit }}</small>
                }
              </th>
              <td>{{ row.shown }}</td>
              <td>{{ row.other }}</td>
              <td>{{ row.difference }}</td>
            </tr>
          }
        </tbody>
      </table>
      <p>{{ t(view().far ? 'models.far' : 'models.close') }}</p>
      <p class="note">{{ t('models.note', { model: view().shown }) }}</p>
    </ng-container>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--mj-space-2);
      padding: var(--mj-space-2);
      border-radius: var(--mj-radius-s);
      background: var(--mj-surface-raised);
      font: var(--mj-font-small);
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    caption {
      text-align: start;
    }
    caption span {
      margin-inline-start: var(--mj-space-2);
    }
    caption span,
    small,
    thead,
    .note {
      color: var(--mj-text-muted);
    }
    p {
      margin: 0;
    }
    small,
    .note {
      font-size: 0.75rem;
    }
    tr {
      border-block-end: 1px solid var(--mj-chart-grid);
    }
    tbody tr:last-child {
      border: 0;
    }
    th,
    td {
      padding: var(--mj-space-1) 0 var(--mj-space-1) var(--mj-space-2);
      font-weight: inherit;
      text-align: end;
      white-space: nowrap;
    }
    th[scope='row'] {
      padding-inline-start: 0;
      text-align: start;
      white-space: normal;
    }
    td {
      font-family: var(--mj-font-family-mono);
    }
    .index {
      font-weight: 600;
    }
  `,
})
export class ModelComparison {
  readonly compared = input.required<ModelDay>();
  readonly day = input.required<string>();
  readonly lang = input.required<string>();

  protected readonly view = computed(() => {
    const compared = this.compared();
    const rows = compared.rows.map(({ id, unit, shown, other }) => {
      const digits = unit === 'mm' ? 1 : 0;
      const number = (value: number, signDisplay?: 'exceptZero') =>
        value
          .toLocaleString(this.lang(), {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
            signDisplay,
          })
          .replace('-', '−');
      // a kiírt, kerekített számok különbsége, hogy a sor fejben is kijöjjön
      const rounded = (value: number) => Number(value.toFixed(digits)) + 0;
      const difference = rounded(rounded(other) - rounded(shown));
      return {
        id,
        unit: id === 'index' ? '' : unit,
        shown: number(rounded(shown)),
        other: number(rounded(other)),
        difference: number(difference, 'exceptZero'),
        apart: Math.abs(difference),
      };
    });
    return {
      day: new Intl.DateTimeFormat(this.lang(), {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(localDayBounds(this.day())[0]),
      shown: NAMES[compared.shown] ?? compared.shown,
      other: NAMES[compared.other] ?? compared.other,
      rows,
      far: rows.some((row) => row.id === 'index' && row.apart >= FAR_APART),
    };
  });
}
