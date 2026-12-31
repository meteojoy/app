import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { longDay } from '../../core/time/local-day';
import { indexColor } from '../map/legend';
import { MapHost } from '../map/map-host';
import { DayBand } from './day-band';
import { addRankMarkers } from './rank-markers';

/** A rangsor egy sora; a napi értékek a lista napjainak sorrendjében. */
export interface RankRow {
  id: string;
  name: string;
  /** Rövid adat a név mellett. */
  meta: string;
  lat: number;
  lon: number;
  index: readonly (number | null)[];
  predictability?: readonly (number | null)[] | null;
}

/** A térkép napjának sorszáma; ha arra nincs adat (Premium nap), az első nap. */
export const dayIndex = (days: readonly string[], day: string | undefined): number =>
  Math.max(days.indexOf(day ?? ''), 0);

/**
 * Helyek rangsora egy napra: napválasztó (közös a térképével), számozott sorok, és ugyanazokkal a
 * számokkal a jelölők a térképen. A sorrendet a hívó adja. Ha a napok nem férnek ki, a lista a hívó
 * panelében oldalra görget, a helyek neve közben a helyén marad.
 */
@Component({
  selector: 'mj-rank-list',
  imports: [DayBand, TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <div class="days" role="group" [attr.aria-label]="t('nearby.day')">
        @for (label of labels(); track label.day; let i = $index) {
          <button
            type="button"
            [attr.aria-label]="label.full"
            [attr.aria-pressed]="i === current()"
            (click)="map.pickDay(label.day)"
          >
            <span class="weekday">{{ label.weekday }}</span>
            <span class="number">{{ label.number }}</span>
          </button>
        }
      </div>
      <ol class="results" [attr.aria-label]="label()">
        @for (row of rows(); track row.id; let i = $index) {
          <li>
            <div class="row">
              <!-- a gomb felülete az egész sor -->
              <button type="button" class="range" (click)="picked.emit(row)">
                <span class="line">
                  <span
                    class="rank"
                    [style.--ring]="indexColor(row.index[current()] ?? 0)"
                    aria-hidden="true"
                    >{{ i + 1 }}</span
                  >
                  <span class="name">{{ row.name }}</span>
                  <span class="meta">{{ row.meta }}</span>
                </span>
              </button>
              @if (removable()) {
                <button
                  type="button"
                  class="remove"
                  [attr.aria-label]="t('favorites.remove', { place: row.name })"
                  (click)="removed.emit(row)"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6-4.8-4.6 6.6-.9z"
                    />
                  </svg>
                </button>
              }
            </div>
            <mj-day-band
              [numbers]="true"
              [dates]="days()"
              [values]="row.index"
              [predictability]="row.predictability"
              [lang]="map.lang()"
              [label]="t('nearby.days', { place: row.name })"
              [current]="current()"
            />
          </li>
        }
      </ol>
    </ng-container>
  `,
  styleUrl: './rank-list.scss',
})
export class RankList {
  /** A napok (`YYYY-MM-DD`). */
  readonly days = input.required<readonly string[]>();
  readonly rows = input.required<readonly RankRow[]>();
  /** A lista neve felolvasva. */
  readonly label = input.required<string>();
  /** A sorok végén csillag, amellyel a hely kivehető. */
  readonly removable = input(false);
  /** Kiválasztott sor, a listából vagy a jelölőjéről. */
  readonly picked = output<RankRow>();
  readonly removed = output<RankRow>();

  protected readonly map = inject(MapHost);
  protected readonly indexColor = indexColor;
  protected readonly current = computed(() => dayIndex(this.days(), this.map.day()));
  protected readonly labels = computed(() => {
    const lang = this.map.lang();
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(lang, { ...options, timeZone: 'UTC' });
    const [weekday, number] = [format({ weekday: 'short' }), format({ day: 'numeric' })];
    return this.days().map((day) => {
      const date = new Date(day);
      return {
        day,
        weekday: weekday.format(date),
        number: number.format(date),
        full: longDay(day, lang),
      };
    });
  });

  constructor() {
    const transloco = inject(TranslocoService);
    effect((onCleanup) => {
      const map = this.map.mapInstance();
      const places = this.rows().map((row, i) => ({
        lat: row.lat,
        lon: row.lon,
        score: row.index[this.current()] ?? 0,
        label: transloco.translate<string>('trips.marker', { rank: i + 1, place: row.name }),
        pick: () => this.picked.emit(row),
      }));
      if (map) onCleanup(addRankMarkers(map, places));
    });
    // a térkép napja a görgetett listán is látszik, akkor is, ha a behúzott lapon váltott
    const injector = inject(Injector);
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const reveal = () =>
      host
        .querySelector('.days [aria-pressed="true"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    effect(() => {
      this.current();
      afterNextRender(reveal, { injector });
    });
    const resized = new ResizeObserver(reveal); // a lap kinyílt, vagy megjöttek a további napok
    resized.observe(host);
    inject(DestroyRef).onDestroy(() => resized.disconnect());
  }
}
