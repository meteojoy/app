import { Component, type Resource, computed, inject, input, output } from '@angular/core';
import type { Manifest } from '@meteojoy/contracts';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { SignInMethods } from '../../core/account/account';
import type { PeakSeries } from '../../core/data/peaks';
import type { PointSeries } from '../../core/data/points';
import { Favorites } from '../../core/favorites/favorites';
import { Clock } from '../../core/time/clock';
import { clockFormat } from '../../core/time/local-day';
import { type IndexLayer, frameDay } from '../map/frames';
import { indexColor } from '../map/legend';
import { type RawVariable, rawLabel } from '../map/scales';
import { THUNDER_FROM } from '../map/thunder';
import { type LatLon, pointSubtitle } from './point-panel';
import { compass, formatValue, peakView, ratedView } from './peak-view';
import {
  inDarkness,
  rawValue,
  sunshineHours,
  thunderChance,
  verdict,
  warningAt,
  warningLine,
} from './point-view';
import { ShareButton } from './share-button';
import { type Sky, skyAt } from './sky';
import { SkyIcon } from './sky-icon';
import { SunLine } from './sun-line';
import { uvMax } from './uv';
import { WindArrow } from './wind-arrow';

/**
 * A kattintott pont buboréka: a kiválasztott tevékenység indexe értékeléssel (csúcson a csúcsé,
 * lásd `ratedView`), a legjobb ablak, csúcsnál a csúcs időjárása, a nap görbéje és a napkelte. A részletek (meteogram, „miért”) a
 * pontpanelen vannak.
 */
@Component({
  selector: 'mj-point-summary',
  imports: [RouterLink, TranslocoDirective, ShareButton, SkyIcon, SunLine, WindArrow],
  host: { '(keydown.escape)': 'closed.emit()' },
  template: `
    <section *transloco="let t; prefix: 'map.point'" [attr.aria-label]="t('title')">
      <header>
        <h2 tabindex="-1">
          @if (point().name ?? (point().near ? t('near', { name: point().near }) : null); as name) {
            <strong>{{ name }}</strong>
          }
          {{ subtitle() }}
        </h2>
        <button
          type="button"
          class="star"
          [attr.aria-label]="t('favorite')"
          [attr.aria-pressed]="favorites.has(point())"
          (click)="favorites.toggle(point())"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6-4.8-4.6 6.6-.9z"
            />
          </svg>
        </button>
        <button type="button" class="close" [attr.aria-label]="t('close')" (click)="closed.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      @if (!manifest().points) {
        <p>{{ t('noPoints') }}</p>
      } @else if (series().error()) {
        <p role="alert">{{ t('error') }}</p>
      } @else if (series().isLoading() || peak().isLoading()) {
        <p role="status">{{ t('loading') }}</p>
      } @else if (!view()) {
        <p>{{ t('noData') }}</p>
      } @else if (view()?.premium) {
        <p>{{ t('premium') }}</p>
      } @else if (score(); as score) {
        @if (reading(); as reading) {
          <p class="reading">
            {{ reading.label }}: <strong>{{ reading.value }}</strong>
          </p>
        }
        <div class="score">
          <div class="ring">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <circle class="track" cx="18" cy="18" r="16" />
              @if (!score.night) {
                <circle
                  cx="18"
                  cy="18"
                  r="16"
                  pathLength="100"
                  [attr.stroke-dasharray]="(score.value ?? 0) + ' 100'"
                  [style.stroke]="score.color"
                />
              }
            </svg>
            <strong class="value">{{ score.night ? '–' : format(score.value) }}</strong>
          </div>
          <div>
            <p class="activity">
              {{ score.name }}
              @if (view()?.summitAt; as at) {
                · {{ t('peak.summit', { time: time(at) }) }}
              }
            </p>
            @if (score.night) {
              <p class="verdict">{{ t('night') }}</p>
            } @else if (score.verdict !== null) {
              <p class="verdict">{{ t('verdict.' + score.verdict) }}</p>
            }
            @let share = view()?.predictability ?? null;
            @if (share !== null) {
              <p class="certainty">{{ t('predictability', { value: format(share) }) }}</p>
            }
          </div>
          @if (sky(); as sky) {
            <div class="sky">
              <mj-sky-icon [sky]="sky" />
              <strong>{{ value(sky.temperature) }}°</strong>
            </div>
          }
        </div>
        @if (sky(); as sky) {
          <p class="note">{{ skyText(sky) }}</p>
        }
        @if (score.night) {
          <p class="note">{{ t('nightNote') }}</p>
        }
        @if (view()?.best; as best) {
          @if (best.end) {
            <p class="best">
              {{
                t('bestWindow', {
                  from: time(best.start),
                  to: time(best.end),
                  value: format(best.value),
                })
              }}
            </p>
          } @else {
            <p class="best">
              {{ t('best', { time: time(best.start), value: format(best.value) }) }}
            </p>
          }
        }
        @if (thunder(); as thunder) {
          <p class="thunder">
            @if (thunder.at) {
              {{ t('thunder.day', { value: format(thunder.value), time: time(thunder.at) }) }}
            } @else {
              {{ t('thunder.hour', { value: format(thunder.value) }) }}
            }
          </p>
        }
        @if (warning(); as warning) {
          <p class="thunder other">{{ warning }}</p>
        }
        @if (summit(); as summit) {
          <p class="summit">
            <strong>{{ t('peak.summit', { time: time(summit.at) }) }}</strong>&ngsp;
            <span
              >{{ value(summit.t) }} {{ summit.units['t'] }}
              @if (summit.feelsLike !== null) {
                ({{ t('peak.feels', { value: value(summit.feelsLike) }) }})
              }
            </span>
            ·
            <span>
              @if (summit.windDir !== null) {
                <mj-wind-arrow
                  [from]="summit.windDir"
                  [label]="t('peak.dir.' + compass(summit.windDir))"
                />
              }
              {{ value(summit.wind) }} {{ summit.units['wind'] }}
              @if (summit.gust !== null) {
                ({{ t('peak.gusts', { value: value(summit.gust) }) }})
              }
            </span>
            ·
            @if (summit.cloud === 1) {
              <span>{{ t('peak.inCloud') }}</span> ·
            }
            <span>
              {{
                t('peak.freezing', {
                  value: value(summit.freezingLevel) + ' ' + summit.units['freezing_level'],
                })
              }}
            </span>
          </p>
        }
        @if (trend(); as trend) {
          <svg
            class="trend"
            role="img"
            [attr.aria-label]="t('trend', { min: format(trend.min), max: format(trend.max) })"
            [attr.viewBox]="'0 0 ' + trend.width + ' 100'"
            [attr.preserveAspectRatio]="'none'"
          >
            @if (trend.now >= 0) {
              <line class="now" [attr.x1]="trend.now" [attr.x2]="trend.now" y1="0" y2="100" />
            }
            <path [attr.d]="trend.path" [style.stroke]="score.color" />
          </svg>
        }
      }

      <mj-sun-line
        class="sun"
        [day]="day()"
        [lat]="point().lat"
        [lon]="point().lon"
        [lang]="lang()"
        [sunshine]="sunshine()"
        [uv]="uv()"
      />
      @if (view(); as view) {
        <div class="actions">
          <button
            type="button"
            class="details"
            [attr.aria-expanded]="expanded()"
            (click)="toggled.emit()"
          >
            {{ t('details') }}
          </button>
          @if (!view.premium && !peak().isLoading()) {
            <mj-share-button
              [manifest]="manifest()"
              [point]="point()"
              [series]="series()"
              [peak]="peak()"
              [frame]="frame()"
              [activity]="activity()"
              [activities]="activities()"
              [lang]="lang()"
            />
          }
        </div>
      }
      @if (reportable()) {
        <a class="observe" routerLink="/observe" [queryParamsHandling]="'preserve'">{{
          t('observe')
        }}</a>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--mj-space-3);
      border-radius: var(--mj-radius-m);
      background: var(--mj-glass);
      backdrop-filter: var(--mj-glass-filter);
      box-shadow: var(--mj-shadow-1);
      color: var(--mj-text);
      font: var(--mj-font-body);
    }
    section {
      display: grid;
      gap: var(--mj-space-2);
      min-inline-size: 15rem;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-block: calc(-1 * var(--mj-space-2));
    }
    h2 {
      flex: 1 1 auto;
      min-inline-size: 0;
      margin: 0;
      color: var(--mj-text-muted);
      font-size: 0.75rem;
      font-weight: 400;
    }
    h2 strong {
      display: block;
      color: var(--mj-text);
      font: var(--mj-font-title);
    }
    h2:focus {
      outline: none;
    }
    p {
      margin: 0;
    }
    .star,
    .close {
      flex: none;
      inline-size: var(--mj-touch-target);
      block-size: var(--mj-touch-target);
      padding: var(--mj-space-3);
      border: 0;
      background: none;
      color: var(--mj-text);
      cursor: pointer;
    }
    .close {
      margin-inline-end: calc(-1 * var(--mj-space-2));
    }
    svg {
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    .star {
      stroke-linejoin: round;
    }
    .star[aria-pressed='true'] {
      color: var(--mj-accent);

      svg {
        fill: currentColor;
      }
    }
    .score {
      display: flex;
      align-items: center;
      gap: var(--mj-space-3);
    }
    .ring {
      display: grid;
      place-items: center;
      inline-size: 3.5rem;
      block-size: 3.5rem;

      > * {
        grid-area: 1 / 1;
      }
      svg {
        inline-size: 100%;
        block-size: 100%;
        rotate: -90deg;
        stroke-width: 3.5;
      }
    }
    .sky {
      display: grid;
      justify-items: center;
      margin-inline-start: auto;

      mj-sky-icon {
        inline-size: 3rem;
        block-size: 3rem;
      }
      strong {
        font: var(--mj-font-title);
        font-variant-numeric: tabular-nums;
        line-height: 1;
      }
    }
    .reading {
      font-variant-numeric: tabular-nums;
    }
    .track {
      stroke: var(--mj-chart-grid);
    }
    .value {
      font: var(--mj-font-title);
    }
    .activity {
      color: var(--mj-text-muted);
      font-size: 0.875rem;
    }
    .verdict {
      font: var(--mj-font-title);
    }
    .note,
    .certainty {
      color: var(--mj-text-muted);
      font: var(--mj-font-small);
    }
    .certainty {
      font-variant-numeric: tabular-nums;
    }
    /* a legjobb idősáv előtt izzó napkorong */
    .best {
      display: flex;
      align-items: center;
      gap: var(--mj-space-2);
    }
    /* ugyanaz a csíkozás, mint a térképen */
    .thunder {
      padding-inline-start: var(--mj-space-3);
      border-inline-start: var(--mj-space-1) solid;
      border-image: repeating-linear-gradient(135deg, var(--mj-thunder) 0 2px, transparent 2px 5px)
        1;
      font-variant-numeric: tabular-nums;
    }
    .other {
      border-image-source: repeating-linear-gradient(
        45deg,
        var(--mj-warning) 0 2px,
        transparent 2px 5px
      );
    }
    .best::before {
      content: '';
      flex: none;
      inline-size: var(--mj-space-2);
      block-size: var(--mj-space-2);
      border-radius: var(--mj-radius-full);
      background: var(--mj-brand-sun);
      box-shadow: var(--mj-glow-sun);
    }
    /* a felirat külön sorban, az értékek egyben törnek */
    .summit {
      font-variant-numeric: tabular-nums;

      strong {
        display: block;
      }
      span {
        white-space: nowrap;
      }
    }
    .trend {
      inline-size: 100%;
      block-size: 2.5rem;

      path,
      line {
        vector-effect: non-scaling-stroke;
      }
    }
    .now {
      stroke: var(--mj-text-muted);
      stroke-width: 1;
      stroke-dasharray: 2 2;
    }
    .sun {
      color: var(--mj-text-muted);
      font-size: 0.75rem;
    }
    .actions {
      display: grid;
      grid-auto-columns: 1fr;
      grid-auto-flow: column;
      gap: var(--mj-space-2);
    }
    .details {
      min-block-size: var(--mj-touch-target);
      border: 1px solid var(--mj-accent);
      border-radius: var(--mj-radius-s);
      background: none;
      color: var(--mj-accent);
      font: var(--mj-font-body);
      font-weight: 600;
      cursor: pointer;
    }
    .observe {
      display: grid;
      place-items: center;
      min-block-size: var(--mj-touch-target);
      color: var(--mj-text);
      font: var(--mj-font-small);
    }
    .details[aria-expanded='true'] {
      background: var(--mj-accent);
      color: var(--mj-surface-raised);
      box-shadow: var(--mj-shadow-pressed);
    }
  `,
})
export class PointSummary {
  readonly manifest = input.required<Manifest>();
  readonly point = input.required<LatLon>();
  readonly series = input.required<Resource<PointSeries | null | undefined>>();
  /** A listás csúcs a pont közelében (csúcs-előrejelzés); `null`: nincs ilyen. */
  readonly peak = input.required<Resource<PeakSeries | null | undefined>>();
  readonly frame = input.required<IndexLayer>();
  readonly activity = input.required<string>();
  readonly activities = input.required<readonly { id: string; name: string }[]>();
  readonly lang = input.required<string>();
  /** A részletes panel nyitva van (a gomb `aria-expanded` állapota). */
  /** A térképen az index helyett látszó nyers réteg. */
  readonly raw = input<{ variable: RawVariable; unit: string }>();
  readonly expanded = input(false);
  readonly closed = output();
  readonly toggled = output();

  protected readonly favorites = inject(Favorites);
  private readonly clock = inject(Clock);
  private readonly transloco = inject(TranslocoService);

  /** A betöltött idősorok; hibánál a `value()` kivételt dobna, ezért előbb a `hasValue()`. */
  protected readonly loaded = computed(() => {
    const series = this.series();
    return series.hasValue() ? series.value() : null;
  });

  protected readonly view = computed(() => {
    const series = this.loaded();
    const peak = this.peak();
    return series
      ? ratedView(
          this.manifest(),
          series,
          (peak.hasValue() && peak.value()) || null,
          this.frame(),
          this.activity(),
          this.point(),
        )
      : null;
  });

  /** A térkép nyers rétegének értéke itt. Csúcson nem: ott a csúcs időjárása van kiírva. */
  protected readonly reading = computed(() => {
    const raw = this.raw();
    const series = this.loaded();
    if (!raw || !series || this.view()?.summitAt) return null;
    const value = rawValue(series, this.frame(), raw.variable);
    const label = rawLabel(raw.variable, this.frame().time.type);
    return {
      label: this.transloco.translate<string>(label, {}, this.lang()),
      value: `${formatValue(value, this.lang(), raw.variable === 'precip' ? 1 : 0)} ${raw.unit}`,
    };
  });

  /** A zivatar esélye, ha a térképen is látszik (5% fölött). */
  protected readonly thunder = computed(() => {
    const series = this.loaded();
    const chance = series && thunderChance(series, this.frame(), this.point());
    return chance && chance.value >= THUNDER_FROM ? chance : null;
  });

  /** A tevékenység figyelmeztetése, napi nézetben az órákkal. */
  protected readonly warning = computed(() => {
    const series = this.loaded();
    const text = this.manifest().activities.find((a) => a.id === this.activity())?.warning;
    const at =
      series &&
      text &&
      warningAt(this.manifest(), series, this.frame(), this.activity(), this.point());
    return at ? warningLine(text[this.lang() as 'hu' | 'en'], at, (d) => this.time(d)) : null;
  });

  protected readonly sunshine = computed(() => {
    const series = this.loaded();
    return series ? sunshineHours(series, this.day(), this.point()) : null;
  });
  protected readonly uv = computed(() => {
    const series = this.loaded();
    return series ? uvMax(series, this.day(), this.point()) : null;
  });

  /** A csúcs időjárása a buborék időpontjában (órás nézetben a kocka, napin a helyi dél). */
  protected readonly summit = computed(() => {
    const peak = this.peak();
    const series = peak.hasValue() ? peak.value() : null;
    const view = series && peakView(this.manifest(), series, this.frame());
    const top = view?.levels[0];
    if (!view || !top) return null;
    const k = view.current;
    return {
      at: view.times[k]!,
      t: top.t[k] ?? null,
      feelsLike: top.feelsLike[k] ?? null,
      wind: top.wind[k] ?? null,
      windDir: top.windDir[k] ?? null,
      gust: top.gust[k] ?? null,
      cloud: top.cloud[k] ?? null,
      freezingLevel: view.freezingLevel[k] ?? null,
      precip: view.precip[k] ?? null,
      snow: top.snow[k] ?? null,
      units: view.units,
    };
  });
  protected readonly compass = compass;

  /** Az ég képe és a hőmérséklet; csúcson a csúcsé, ugyanarra az időpontra, mint az index. */
  protected readonly sky = computed(() => {
    const series = this.loaded();
    const summit = this.view()?.summitAt ? this.summit() : null;
    return series ? skyAt(series, this.frame(), this.point(), summit) : null;
  });

  protected readonly score = computed(() => {
    const id = this.activity();
    const value = this.view()?.activities.find((a) => a.id === id)?.value ?? null;
    const night = inDarkness(this.manifest(), id, this.frame(), this.point());
    return {
      value,
      night,
      name: this.activities().find((a) => a.id === id)?.name ?? id,
      verdict: value === null ? null : verdict(value),
      color: value === null || night ? 'var(--mj-text-muted)' : indexColor(value),
    };
  });

  /** A nap órás indexe SVG-útvonalként (y: 100 − index); a hiányzó óra megszakítja a vonalat. */
  protected readonly trend = computed(() => {
    const hours = this.view()?.hours ?? [];
    const values = hours.map((h) => h.value).filter((v) => v !== null);
    if (values.length < 2) return null;
    let path = '';
    let pen = 'M';
    hours.forEach(({ value }, x) => {
      if (value === null) {
        pen = 'M';
        return;
      }
      path += `${pen}${x} ${100 - value}`;
      pen = 'L';
    });
    const { time } = this.frame();
    // csúcson a csúcs legközelebbi lépése, különben a kocka órája
    const at = this.view()?.summitAt?.toISOString() ?? (time.type === 'hour' && iso(time.valid));
    const now = time.type === 'hour' ? hours.findIndex((h) => h.at.toISOString() === at) : -1;
    return {
      path,
      width: hours.length - 1,
      now,
      min: Math.min(...values),
      max: Math.max(...values),
    };
  });

  protected readonly day = computed(() => frameDay(this.frame()));

  /** Észlelés csak a mai vagy múltbeli napról küldhető, és csak ha a fiókok élnek. */
  private readonly accounts = inject(SignInMethods).list;
  protected readonly reportable = computed(
    () => this.accounts().length > 0 && this.day() <= this.clock.today(),
  );

  protected readonly subtitle = computed(() => pointSubtitle(this.point(), this.lang()));

  private readonly timeFormat = computed(() => clockFormat(this.lang()));

  /** „Erősen felhős, hózápor: gomolyos rétegfelhő és pehelyfelhő. Napközben legfeljebb 4 °C.” */
  protected skyText(sky: Sky): string {
    const t = (key: string, params = {}) =>
      this.transloco.translate<string>(`map.point.sky.${key}`, params, this.lang());
    const list = new Intl.ListFormat(this.lang(), { type: 'conjunction' });
    const cover = COVER.filter((from) => sky.oktas >= from).length - 1;
    const what = [
      t(`cover.${cover}`),
      ...(sky.precipitation ? [t(`precipitation.${sky.precipitation}`)] : []),
      ...(sky.thunder ? [t('thunder')] : []),
    ].join(', ');
    const kinds = list.format(sky.clouds.map((kind) => t(`clouds.${kind}`)));
    const highest = sky.daily ? ` ${t('highest', { value: this.value(sky.temperature) })}` : '';
    return `${what}${kinds && `: ${kinds}`}.${highest}`;
  }

  protected format(value: number | null): string {
    return value === null ? '–' : value.toLocaleString(this.lang(), { maximumFractionDigits: 0 });
  }

  /** A csúcs értékei („-0” nélkül). */
  protected value(value: number | null): string {
    return formatValue(value, this.lang());
  }

  protected time(date: Date | null): string {
    return date ? this.timeFormat().format(date) : '–';
  }
}

/** A borultság szavai ennyi nyolcadtól: derült, gyengén, közepesen, erősen felhős, borult. */
const COVER = [0, 1, 3, 6, 8] as const;

const iso = (value: string) => new Date(value).toISOString();
