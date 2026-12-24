import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { type PeakView, compass, formatValue } from './peak-view';
import { WindArrow } from './wind-arrow';

/**
 * A csúcs-előrejelzés a nap lépéseire, három magasságban (csúcs, közép, völgy): hőmérséklet és szél,
 * alatta az egész hegyre a fagyhatár és a csapadék. A buborék oszlopa kiemelve. Ha keskeny a
 * képernyő, vízszintesen görgethető, a mértékegység-oszlop helyben marad.
 */
@Component({
  selector: 'mj-peak-table',
  imports: [TranslocoDirective, WindArrow],
  template: `
    <ng-container *transloco="let t; prefix: 'map.point.peak'">
      <h3>{{ t('title') }}</h3>
      <div class="scroll" tabindex="0" role="region" [attr.aria-label]="t('title')">
        <table>
          <thead>
            <tr>
              <td></td>
              @for (time of view().times; track $index) {
                <th scope="col" [class.current]="$index === view().current">{{ hour(time) }}</th>
              }
            </tr>
          </thead>
          @for (row of view().levels; track row.level) {
            <tbody>
              <tr>
                <th scope="rowgroup" class="group" [attr.colspan]="columns()">
                  <span>
                    {{
                      t('levelHeading', {
                        level: t('level.' + row.level),
                        elevation: format(row.elevation, 0),
                      })
                    }}
                  </span>
                </th>
              </tr>
              <tr>
                <th scope="row">{{ view().units['t'] }}</th>
                @for (v of row.t; track $index) {
                  <td [class.current]="$index === view().current">{{ format(v, 0) }}</td>
                }
              </tr>
              <tr>
                <th scope="row">{{ view().units['wind'] }}</th>
                @for (v of row.wind; track $index) {
                  @let dir = row.windDir[$index] ?? null;
                  <td [class.current]="$index === view().current">
                    @if (dir !== null) {
                      <mj-wind-arrow [from]="dir" [label]="t('dir.' + compass(dir))" />
                    }
                    {{ format(v, 0) }}
                  </td>
                }
              </tr>
            </tbody>
          }
          @for (row of whole(); track row.variable) {
            <tbody>
              <tr>
                <th scope="rowgroup" class="group" [attr.colspan]="columns()">
                  <span>{{ t(row.variable) }}</span>
                </th>
              </tr>
              <tr>
                <th scope="row">{{ view().units[row.variable] }}</th>
                @for (v of row.values; track $index) {
                  <td [class.current]="$index === view().current">{{ format(v, row.digits) }}</td>
                }
              </tr>
            </tbody>
          }
        </table>
      </div>
    </ng-container>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--mj-space-2);
    }
    h3 {
      margin: 0;
      font-size: 0.875rem;
    }
    /* tömör háttér: a sűrű számsor a színes térkép fölött is olvasható, és a helyben maradó oszlop
       eltakarja, ami alá görget */
    .scroll {
      overflow-x: auto;
      border-radius: var(--mj-radius-s);
      background: var(--mj-surface-raised);
    }
    table {
      border-collapse: collapse;
      font: var(--mj-font-data);
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: var(--mj-space-1);
      white-space: nowrap;
    }
    td {
      text-align: end;
    }
    thead th {
      color: var(--mj-text-muted);
      font: var(--mj-font-label);
      text-align: end;
    }
    /* a címkeoszlop és a csoportcímek vízszintes görgetéskor helyben maradnak */
    thead td,
    th[scope='row'] {
      position: sticky;
      inset-inline-start: 0;
      background: var(--mj-surface-raised);
      color: var(--mj-text-muted);
      font: var(--mj-font-label);
      text-align: start;
    }
    .group span {
      position: sticky;
      inset-inline-start: var(--mj-space-1);
    }
    .group {
      padding-block-start: var(--mj-space-2);
      border-block-end: 1px solid var(--mj-chart-grid);
      font: var(--mj-font-label);
      letter-spacing: var(--mj-label-tracking);
      text-align: start;
      text-transform: uppercase;
    }
    .current {
      background: var(--mj-chart-grid);
      font-weight: 600;
    }
  `,
})
export class PeakTable {
  readonly view = input.required<PeakView>();
  readonly lang = input.required<string>();

  protected readonly compass = compass;
  protected readonly columns = computed(() => this.view().times.length + 1);
  /** Az egész hegyre vonatkozó sorok, mindegyik saját csoportban. */
  protected readonly whole = computed(() => [
    { variable: 'freezing_level', values: this.view().freezingLevel, digits: 0 },
    { variable: 'precip', values: this.view().precip, digits: 1 },
  ]);
  // mint a meteogram tengelye
  private readonly hourFormat = computed(
    () => new Intl.DateTimeFormat(this.lang(), { hour: 'numeric' }),
  );

  protected hour(time: Date): string {
    return this.hourFormat().format(time);
  }

  protected format(value: number | null, digits: number): string {
    return formatValue(value, this.lang(), digits);
  }
}
