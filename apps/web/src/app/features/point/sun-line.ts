import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { clockFormat } from '../../core/time/local-day';
import { sunTimes } from './sun';
import { uvLevel } from './uv';

/**
 * A pont napadatai a kocka helyi napján: napkelte, napnyugta, a nappal hossza, a várható
 * napsütés, az UV-index, a részleteknél az arany óra is.
 */
@Component({
  selector: 'mj-sun-line',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t; prefix: 'map.point'">
      @let sun = times();
      @if (sun.sunrise || sun.sunset) {
        <p>
          <span>{{ t('sunrise') }} {{ clock(sun.sunrise) }}</span> ·
          <span>{{ t('sunset') }} {{ clock(sun.sunset) }}</span> ·
          <span>{{ t('daylight', duration()) }}</span>
          @if (sunshine() !== null) {
            · <span>{{ t('sunshine', { hours: sunshineLabel() }) }}</span>
          }
          @if (uvShown(); as uv) {
            · <span>{{ t('uv', { value: uv.value, level: t('uvLevel.' + uv.level) }) }}</span>
          }
        </p>
      } @else {
        <p>{{ sun.daylightMinutes > 0 ? t('polarDay') : t('polarNight') }}</p>
      }
      @if (golden() && sun.golden.length > 0) {
        <p>{{ t('golden', { ranges: goldenRanges() }) }}</p>
      }
    </ng-container>
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0;
    }
    /* az értékek egyben törnek */
    span {
      white-space: nowrap;
    }
  `,
})
export class SunLine {
  /** A helyi nap (`YYYY-MM-DD`). */
  readonly day = input.required<string>();
  readonly lat = input.required<number>();
  readonly lon = input.required<number>();
  readonly lang = input.required<string>();
  /** A napsütéses órák becslése (`sunshineHours`); `null`: nincs hozzá adat. */
  readonly sunshine = input<number | null>(null);
  /** A nap legnagyobb UV-indexe (`uvMax`); `null`: nincs hozzá adat. */
  readonly uv = input<number | null>(null);
  /** Az arany óra és az alacsony UV-index is (a részleteknél; a buborékban nem fér el). */
  readonly golden = input(false);

  protected readonly times = computed(() => sunTimes(this.day(), this.lat(), this.lon()));
  protected readonly duration = computed(() => {
    const minutes = this.times().daylightMinutes;
    return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
  });
  protected readonly sunshineLabel = computed(() =>
    Math.round(this.sunshine() ?? 0).toLocaleString(this.lang()),
  );
  /** A WHO szerint 3-tól kell védekezni: a buborék csak onnantól írja ki. */
  protected readonly uvShown = computed(() => {
    const uv = this.uv();
    if (uv === null) return null;
    const value = Math.round(uv);
    return this.golden() || value >= 3 ? { value, level: uvLevel(value) } : null;
  });
  protected readonly goldenRanges = computed(() =>
    this.times()
      .golden.map((r) => this.clockFormat().formatRange(r.start, r.end))
      .join(', '),
  );

  private readonly clockFormat = computed(() =>
    clockFormat(this.lang(), { hour: 'numeric', minute: '2-digit' }),
  );

  protected clock(date: Date | null): string {
    return date ? this.clockFormat().format(date) : '–';
  }
}
