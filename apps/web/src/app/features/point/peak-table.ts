import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { clockFormat } from '../../core/time/local-day';
import { type PeakView, compass, formatValue } from './peak-view';
import { indexColor } from '../map/legend';
import { WindArrow } from './wind-arrow';

/**
 * A csúcs-előrejelzés a nap lépéseire, három magasságban (csúcs, közép, völgy): a csúcson a
 * tevékenység indexe, hőmérséklet, hőérzet, szél, a csúcson lökés, felhő, és csapadékos órában a hó-hányad; alatta az egész hegyre a fagyhatár,
 * a csapadék és a felhőalap. A buborék oszlopa kiemelve. Ha keskeny a képernyő, vízszintesen
 * görgethető, a címkeoszlop helyben marad.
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
          @for (group of groups(); track group.level) {
            <tbody>
              <tr>
                <th scope="rowgroup" class="group" [attr.colspan]="columns()">
                  <span>
                    {{
                      t('levelHeading', {
                        level: t('level.' + group.level),
                        elevation: format(group.elevation, 0),
                      })
                    }}
                  </span>
                </th>
              </tr>
              @for (row of group.rows; track row.variable) {
                <tr>
                  <th scope="row">
                    {{ t('row.' + row.variable, { unit: view().units[row.variable] }) }}
                  </th>
                  @for (v of row.values; track $index) {
                    <td [class.current]="$index === view().current">
                      @switch (row.variable) {
                        @case ('wind') {
                          @let dir = group.windDir[$index] ?? null;
                          @if (dir !== null) {
                            <mj-wind-arrow [from]="dir" [label]="t('dir.' + compass(dir))" />
                          }
                          {{ format(v, 0) }}
                        }
                        @case ('index') {
                          @if (v !== null) {
                            <span class="dot" [style.background]="indexColor(v)"></span>
                          }
                          {{ format(v, 0) }}
                        }
                        @case ('cloud') {
                          @if (v === 1) {
                            <svg
                              class="cloud"
                              viewBox="0 0 16 12"
                              role="img"
                              [attr.aria-label]="t('inCloud')"
                            >
                              <path
                                d="M4.5 10.5h7.5a3 3 0 0 0 0-6 4 4 0 0 0-7.6-.9A3.5 3.5 0 0 0 4.5 10.5Z"
                              />
                            </svg>
                          }
                        }
                        @case ('snow') {
                          {{ v === null ? '' : format(v, 0) }}
                        }
                        @default {
                          {{ format(v, 0) }}
                        }
                      }
                    </td>
                  }
                </tr>
              }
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
    .dot {
      display: inline-block;
      inline-size: 0.5em;
      block-size: 0.5em;
      border-radius: 50%;
      vertical-align: middle;
    }
    .cloud {
      inline-size: 1.25em;
      block-size: 1em;
      vertical-align: middle;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.25;
      stroke-linejoin: round;
    }
  `,
})
export class PeakTable {
  readonly view = input.required<PeakView>();
  readonly lang = input.required<string>();

  protected readonly compass = compass;
  protected readonly indexColor = indexColor;
  protected readonly columns = computed(() => this.view().times.length + 1);
  /**
   * Szintenként a sorok; amelyikben nincs érték, kimarad (a lökés a közép- és a völgyszinten, a
   * hó-hányad száraz napon). A hó-hányad csak ott látszik, ahol a csapadék a táblázatban nem nulla.
   */
  protected readonly groups = computed(() => {
    const view = this.view();
    // a csapadéksor egy tizedesre kerekít: ami ott 0, az száraz óra
    const wet = view.precip.map((p) => Math.round((p ?? 0) * 10) > 0);
    return view.levels.map((level) => ({
      level: level.level,
      elevation: level.elevation,
      windDir: level.windDir,
      rows: [
        { variable: 'index', values: level.index },
        { variable: 't', values: level.t },
        { variable: 'feels_like', values: level.feelsLike },
        { variable: 'wind', values: level.wind },
        { variable: 'gust', values: level.gust },
        { variable: 'cloud', values: level.cloud },
        { variable: 'snow', values: level.snow.map((v, k) => (wet[k] ? v : null)) },
      ].filter((row) => row.values.some((v) => v !== null)),
    }));
  });
  /**
   * Az egész hegyre vonatkozó sorok, mindegyik saját csoportban. Nyáron a pipeline nem ad felhőt (a
   * jel akkor megbízhatatlan), ilyenkor a felhőalap sora is kimarad; télen az üres felhőalap azt
   * jelenti, hogy nincs felhő.
   */
  protected readonly whole = computed(() => {
    const { freezingLevel, precip, cloudBase, levels } = this.view();
    const cloudKnown = levels.some((level) => level.cloud.some((v) => v !== null));
    return [
      { variable: 'freezing_level', values: freezingLevel, digits: 0 },
      { variable: 'precip', values: precip, digits: 1 },
      ...(cloudKnown ? [{ variable: 'cloud_base', values: cloudBase, digits: 0 }] : []),
    ];
  });
  // mint a meteogram tengelye
  private readonly hourFormat = computed(() => clockFormat(this.lang(), { hour: 'numeric' }));

  protected hour(time: Date): string {
    return this.hourFormat().format(time);
  }

  protected format(value: number | null, digits: number): string {
    return formatValue(value, this.lang(), digits);
  }
}
