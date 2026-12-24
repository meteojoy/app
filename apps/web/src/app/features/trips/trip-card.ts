import { Component, computed, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import type { RouteAirport } from '@meteojoy/contracts';
import { indexColor } from '../map/legend';
import { flightsUrl, staysUrl } from './partner-links';
import { type Trip, stayPredictability } from './rank';

const DAY_MS = 86_400_000;

/**
 * Egy célpont a rangsorban: időpontok, légitársaságok, a tartózkodás napi indexe, foglalás. A
 * napi cella a térképhez hasonlóan halványul a bizonytalansággal (100 % → fed, 0 % → 50 %).
 */
@Component({
  selector: 'mj-trip-card',
  imports: [TranslocoDirective],
  template: `
    <article *transloco="let t; prefix: 'trips'">
      <header>
        <span class="rank" [style.--ring]="color()" aria-hidden="true">{{ rank() }}</span>
        <h3>
          {{ airport().city || airport().name }}
          <small
            >{{ country() }} · {{ trip().to }}
            @for (tag of airport().tags ?? []; track tag) {
              · {{ t('tags.' + tag) }}
            }
          </small>
        </h3>
        <span class="score" [attr.aria-label]="t('score', { value: score() })">{{ score() }}</span>
      </header>
      <p class="when">
        <span>{{ dates() }}</span>
        <span>{{ airlines().join(', ') }}</span>
      </p>
      <ol class="band" [attr.aria-label]="t('days')">
        @for (day of band(); track day.date) {
          @let label = day.share === null ? t('day', day) : t('dayShare', day);
          <li [style.background]="day.color" [style.opacity]="day.opacity" [attr.title]="label">
            <span class="visually-hidden">{{ label }}</span>
          </li>
        }
      </ol>
      @if (share() !== null) {
        <p class="note">{{ t('predictability', { value: share() }) }}</p>
      }
      @if (trip().seasonal) {
        <p class="note">{{ t('seasonal') }}</p>
      }
      @if (!trip().confirmed) {
        <p class="note">{{ t('unconfirmed') }}</p>
      }
      <div class="actions">
        <button type="button" (click)="show.emit()">{{ t('show') }}</button>
        <a [href]="flights()" target="_blank" rel="noopener">{{ t('flights') }}</a>
        <a [href]="stays()" target="_blank" rel="noopener">{{ t('stays') }}</a>
      </div>
    </article>
  `,
  styleUrl: './trip-card.scss',
})
export class TripCard {
  readonly trip = input.required<Trip>();
  readonly rank = input.required<number>();
  readonly from = input.required<string>();
  readonly airport = input.required<RouteAirport>();
  /** A légitársaságok neve kód szerint. */
  readonly names = input.required<Record<string, string>>();
  readonly lang = input.required<string>();
  readonly show = output();

  protected readonly score = computed(() => Math.round(this.trip().score));
  protected readonly color = computed(() => indexColor(this.trip().score));
  protected readonly airlines = computed(() =>
    this.trip().airlines.map((code) => this.names()[code] ?? code),
  );
  protected readonly country = computed(
    () =>
      new Intl.DisplayNames(this.lang(), { type: 'region' }).of(this.airport().country) ??
      this.airport().country,
  );
  protected readonly dates = computed(() =>
    new Intl.DateTimeFormat(this.lang(), {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).formatRange(utc(this.trip().depart), utc(this.trip().back)),
  );
  protected readonly band = computed(() => {
    const format = new Intl.DateTimeFormat(this.lang(), { weekday: 'short', timeZone: 'UTC' });
    const start = utc(this.trip().depart).getTime();
    return this.trip().days.map((value, i) => {
      const date = new Date(start + i * DAY_MS);
      const share = this.trip().predictability?.[i] ?? null;
      return {
        date: date.toISOString(),
        day: format.format(date),
        value,
        share,
        color: indexColor(value),
        opacity: share === null ? 1 : 0.5 + share / 200,
      };
    });
  });
  protected readonly share = computed(() => {
    const value = stayPredictability(this.trip().predictability ?? []);
    return value === null ? null : Math.round(value);
  });
  protected readonly flights = computed(() =>
    flightsUrl(this.from(), this.trip().to, this.trip().depart, this.trip().back),
  );
  protected readonly stays = computed(() =>
    staysUrl(
      this.airport().city || this.airport().name,
      this.trip().depart,
      this.trip().back,
      this.lang(),
    ),
  );
}

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
