import { Component, computed, inject, input, output } from '@angular/core';
import type { Manifest } from '@meteojoy/contracts';
import { TranslocoDirective } from '@jsverse/transloco';
import { Clock } from '../../core/time/clock';
import { longDay } from '../../core/time/local-day';
import { type FavoriteForecast, favoriteDays } from '../favorites/favorite-days';
import { indexColor } from '../map/legend';
import { worthNaming } from './point-view';

/** Egy tevékenység sora: a kerekített index a napok sorrendjében. */
export interface MatrixRow {
  id: string;
  index: (number | null)[];
  /** A legjobb nap értéke; `null`, ha egyik nap sem ér semmit. */
  best: number | null;
  /** A sor a csúcs indexe, nem a modell felszínéé. */
  summit: boolean;
}

/** A nap × tevékenység mátrix; a csomagok (ingyenes, Premium) napjai egymás után, `today`-tól. */
export function dayMatrix(
  manifest: Manifest,
  forecasts: readonly FavoriteForecast[],
  point: { lat: number; lon: number },
  today: string,
  timeZone?: string,
): { days: string[]; rows: MatrixRow[] } {
  const packs = forecasts.map((forecast) => ({
    forecast,
    // a futás napja éjfél után már tegnap, az nem kell
    days: forecast.series?.pack.days.filter((day) => day >= today) ?? [],
  }));
  return {
    days: packs.flatMap(({ days }) => days),
    rows: manifest.activities.map(({ id }) => {
      const parts = packs.map(({ forecast, days }) =>
        favoriteDays(manifest, forecast, id, point, days, timeZone),
      );
      const index = parts.flatMap((part) => part.index);
      const best = Math.max(0, ...index.map((value) => value ?? 0));
      return {
        id,
        index,
        best: worthNaming(best) ? best : null,
        summit: parts.some((part) => part.summit),
      };
    }),
  };
}

/**
 * „Legjobb nap”: soronként egy tevékenység, oszloponként egy nap, a cellában a napi index a térkép
 * színével; soronként a legjobb nap keretben. Egy oszlopra koppintva a térkép arra a napra ugrik.
 */
@Component({
  selector: 'mj-day-matrix',
  imports: [TranslocoDirective],
  template: `
    @if (days().length) {
      <figure *transloco="let t; prefix: 'map.point.matrix'">
        <figcaption>{{ t('title') }}</figcaption>
        <div class="scroller">
          <table [attr.aria-label]="t('title')" [style.--rows]="rows().length">
            <thead>
              <tr>
                <td></td>
                @for (day of days(); track day.date) {
                  <th scope="col">
                    <button
                      type="button"
                      [attr.aria-pressed]="day.date === selected()"
                      (click)="picked.emit(day.date)"
                    >
                      <span class="visually-hidden">{{ day.long }}</span>
                      <span aria-hidden="true">{{ day.weekday }}</span>
                      <strong aria-hidden="true">{{ day.number }}</strong>
                    </button>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <th scope="row" [class.current]="row.id === activity()">{{ row.name }}</th>
                  @for (cell of row.cells; track $index) {
                    <td [class.best]="cell.best" [style.--tint]="cell.tint">
                      {{ cell.value ?? '–' }}
                      @if (cell.best) {
                        <span class="visually-hidden">{{ t('best') }}</span>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (summits(); as names) {
          <p>{{ t('summit', { names }) }}</p>
        }
      </figure>
    }
  `,
  styles: `
    figure,
    p {
      margin: 0;
    }
    figcaption,
    p {
      color: var(--mj-text-muted);
      font: var(--mj-font-small);
    }
    .scroller {
      overflow-x: auto;
      border-radius: var(--mj-radius-s);
      background: var(--mj-surface-raised);
    }
    table {
      --row: 1.75rem;
      inline-size: 100%;
      border-spacing: 0;
      font: var(--mj-font-small);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    th,
    td {
      padding: 0;
      font-weight: 400;
    }
    thead th {
      position: relative;
      min-inline-size: 2.25rem; /* telefonon az ingyenes hat nap görgetés nélkül kifér */
    }
    /* a nevek vízszintes görgetéskor is látszanak, a napok gombjai alattuk futnak el */
    tr > :first-child {
      position: sticky;
      inset-inline-start: 0;
      z-index: 1;
      inline-size: 1px;
      padding-inline: var(--mj-space-1) var(--mj-space-2);
      background: var(--mj-surface-raised);
      text-align: start;
      white-space: nowrap;
    }
    tbody tr {
      block-size: var(--row);
    }
    tbody td {
      border: 1px solid var(--mj-surface-raised);
      border-radius: var(--mj-radius-s);
      background: color-mix(in srgb, var(--tint) 50%, var(--mj-surface-raised));
    }
    .best {
      outline: 2px solid var(--mj-text);
      outline-offset: -3px;
      font-weight: 700;
    }
    .current {
      font-weight: 600;
    }
    button {
      display: grid;
      place-content: center;
      inline-size: 100%;
      min-block-size: var(--mj-touch-target);
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      line-height: 1.2;
      cursor: pointer;
    }
    /* a gomb az egész oszlop: a fejléc alatt a nap összes cellájára ráér */
    button::after {
      position: absolute;
      inset: 0 0 calc(-1 * var(--rows) * var(--row));
      border-radius: var(--mj-radius-s);
      content: '';
    }
    /* a térkép napja: benyomva, mint a napnaptár kiválasztott napja */
    button[aria-pressed='true']::after {
      box-shadow: var(--mj-shadow-pressed);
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
export class DayMatrix {
  readonly manifest = input.required<Manifest>();
  /** A pont előrejelzése csomagonként, időrendben. */
  readonly forecasts = input.required<readonly FavoriteForecast[]>();
  readonly point = input.required<{ lat: number; lon: number }>();
  /** A térkép tevékenysége és napja. */
  readonly activity = input.required<string>();
  readonly selected = input<string>();
  readonly activities = input.required<readonly { id: string; name: string }[]>();
  readonly lang = input.required<string>();
  /** A koppintott nap (YYYY-MM-DD). */
  readonly picked = output<string>();

  private readonly clock = inject(Clock);
  private readonly matrix = computed(() =>
    dayMatrix(this.manifest(), this.forecasts(), this.point(), this.clock.today()),
  );

  protected readonly days = computed(() => {
    const weekday = new Intl.DateTimeFormat(this.lang(), { weekday: 'short', timeZone: 'UTC' });
    return this.matrix().days.map((date) => ({
      date,
      weekday: weekday.format(new Date(date)),
      number: new Date(date).getUTCDate(),
      long: longDay(date, this.lang()),
    }));
  });

  protected readonly rows = computed(() =>
    this.matrix().rows.map(({ id, index, best, summit }) => ({
      id,
      summit,
      name: this.activities().find((a) => a.id === id)?.name ?? id,
      cells: index.map((value) => ({
        value,
        best: best !== null && value === best,
        tint: value === null ? 'transparent' : indexColor(value),
      })),
    })),
  );

  /** A tevékenységek, amelyeknek a sora a csúcsra szól. */
  protected readonly summits = computed(() =>
    this.rows()
      .filter((row) => row.summit)
      .map((row) => row.name)
      .join(', '),
  );
}
