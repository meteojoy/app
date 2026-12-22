import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { sunTimes } from './sun';

/**
 * A pont napadatai a kocka helyi napján: napkelte, napnyugta, a nappal hossza, a részleteknél az
 * arany óra is.
 */
@Component({
  selector: 'mj-sun-line',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t; prefix: 'map.point'">
      @let sun = times();
      @if (sun.sunrise || sun.sunset) {
        <p>
          {{ t('sunrise') }} {{ clock(sun.sunrise) }} · {{ t('sunset') }} {{ clock(sun.sunset) }} ·
          {{ t('daylight', duration()) }}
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
  `,
})
export class SunLine {
  /** A helyi nap (`YYYY-MM-DD`). */
  readonly day = input.required<string>();
  readonly lat = input.required<number>();
  readonly lon = input.required<number>();
  readonly lang = input.required<string>();
  /** Az arany óra is (a részleteknél; a buborékban nem fér el). */
  readonly golden = input(false);

  protected readonly times = computed(() => sunTimes(this.day(), this.lat(), this.lon()));
  protected readonly duration = computed(() => {
    const minutes = this.times().daylightMinutes;
    return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
  });
  protected readonly goldenRanges = computed(() =>
    this.times()
      .golden.map((r) => this.clockFormat().formatRange(r.start, r.end))
      .join(', '),
  );

  private readonly clockFormat = computed(
    () => new Intl.DateTimeFormat(this.lang(), { hour: 'numeric', minute: '2-digit' }),
  );

  protected clock(date: Date | null): string {
    return date ? this.clockFormat().format(date) : '–';
  }
}
