import {
  Component,
  type ElementRef,
  type Resource,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
  viewChild,
} from '@angular/core';
import type { Manifest } from '@meteojoy/contracts';
import { TranslocoDirective } from '@jsverse/transloco';
import { Clock } from '../../core/time/clock';
import { clockFormat } from '../../core/time/local-day';
import type { PeakSeries } from '../../core/data/peaks';
import type { PointSeries } from '../../core/data/points';
import { SheetHandle } from '../../core/ui/sheet-handle';
import type { FavoriteForecast } from '../favorites/favorite-days';
import { type IndexLayer, frameDay } from '../map/frames';
import { indexColor } from '../map/legend';
import { IndexBreakdown } from './breakdown';
import { NOTABLE, frameBreakdown, indexLosses, reasons } from './breakdown-view';
import { DayMatrix } from './day-matrix';
import { Meteogram } from './meteogram';
import { ModelComparison } from './model-comparison';
import { Outlook } from './outlook';
import { PeakTable } from './peak-table';
import { formatValue, peakView, ratedView } from './peak-view';
import { bestStart, dayRevisions, modelDay, sunshineHours, worthNaming } from './point-view';
import { Revisions } from './revisions';
import { ShareButton } from './share-button';
import { SunLine } from './sun-line';
import { uvMax } from './uv';
import { YearChart } from './year-chart';

export interface LatLon {
  lat: number;
  lon: number;
  /** A helykeresőből vagy a csúcsrétegről választott pont neve. */
  name?: string;
  /** A legközelebbi település neve, ha a pontnak nincs saját neve. */
  near?: string;
  /** Csúcs magassága, méter. */
  elevation?: number;
}

/** A pont alcíme: csúcsnál a magasság, máskor a koordináták. */
export function pointSubtitle(point: LatLon, lang: string): string {
  return point.elevation === undefined
    ? `${point.lat.toFixed(2)}, ${point.lon.toFixed(2)}`
    : new Intl.NumberFormat(lang, { style: 'unit', unit: 'meter' }).format(point.elevation);
}

/**
 * A kattintott pont panelje: minden tevékenység indexe a térkép kockájára, a legjobb nap, a legjobb
 * ablak, a „miért”,
 * a következő napok ENS-sávja (EPSgram), csúcsnál a háromszintes csúcs-előrejelzés, és a nap.
 */
@Component({
  selector: 'mj-point-panel',
  imports: [
    TranslocoDirective,
    DayMatrix,
    IndexBreakdown,
    Meteogram,
    ModelComparison,
    Outlook,
    PeakTable,
    Revisions,
    ShareButton,
    SheetHandle,
    SunLine,
    YearChart,
  ],
  host: { '(keydown.escape)': 'closed.emit()' },
  template: `
    <section *transloco="let t; prefix: 'map.point'" [attr.aria-label]="t('title')">
      <mj-sheet-handle
        [label]="t('sheet')"
        [expanded]="tall()"
        (stepped)="resized.emit($event)"
        (tapped)="resized.emit(tall() ? -1 : 1)"
      />
      <header>
        <h2 #heading tabindex="-1">
          {{ point().name ?? (point().near ? t('near', { name: point().near }) : t('title')) }}
          <small>{{ subtitle() }}</small>
        </h2>
        <button type="button" class="close" [attr.aria-label]="t('close')" (click)="closed.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>
      <div class="content">
        @if (!manifest().points) {
          <p>{{ t('noPoints') }}</p>
        } @else if (series().error()) {
          <p role="alert">{{ t('error') }}</p>
        } @else if (series().isLoading()) {
          <p role="status">{{ t('loading') }}</p>
        } @else if (!view()) {
          <p>{{ t('noData') }}</p>
        } @else if (view(); as view) {
          @if (view.premium) {
            <p>{{ t('premium') }}</p>
          } @else {
            <div class="body">
              <div class="facts">
                <ul class="activities">
                  @for (a of view.activities; track a.id) {
                    <li [class.current]="a.id === activity()">
                      <span
                        class="swatch"
                        aria-hidden="true"
                        [style.background]="color(a.value)"
                      ></span>
                      <span>
                        {{ name(a.id) }}
                        @if (a.summit) {
                          <small>{{ t('atSummit') }}</small>
                        }
                      </span>
                      <strong>{{ format(a.value, 0) }}</strong>
                    </li>
                  }
                </ul>
                <p class="reason">
                  @for (r of reasons(); track r.id) {
                    {{
                      t($first ? 'reason.main' : 'reason.also', {
                        what: t('reason.what.' + r.id, { value: r.value }),
                      })
                    }}{{ r.when ? ' ' + t('reason.' + r.when, r) : '' }}.
                  } @empty {
                    {{ reasons() ? t('reason.none') : t('nightNote') }}
                  }
                  @if (raised()) {
                    {{ t('reason.raised') }}
                  }
                </p>
                @if (view.summitAt) {
                  <p class="note">{{ t('summitNote') }}</p>
                } @else if (frame().model === 'ifs-ens') {
                  <p class="note">{{ t('medianNote') }}</p>
                }
                <mj-day-matrix
                  [manifest]="manifest()"
                  [forecasts]="forecasts()"
                  [point]="point()"
                  [activity]="activity()"
                  [selected]="day()"
                  [activities]="activities()"
                  [lang]="lang()"
                  (picked)="picked.emit($event)"
                />
                <div class="start">
                  <h3>{{ t('start.title') }}</h3>
                  <label>
                    {{ t('start.length') }}
                    <select (change)="length.set(+$any($event.target).value)">
                      @for (hours of lengths; track hours) {
                        <option [value]="hours" [selected]="hours === length()">
                          {{ t('start.hours', { hours }) }}
                        </option>
                      }
                    </select>
                  </label>
                  <p role="status">
                    @if (start(); as start) {
                      {{
                        worthNaming(start.value)
                          ? t('start.best', {
                              from: time(start.start),
                              to: time(start.end),
                              value: format(start.value, 0),
                            })
                          : t('start.poor')
                      }}
                    } @else {
                      {{ t('start.none') }}
                    }
                  </p>
                </div>
                @if (view.why; as why) {
                  <h3>{{ t('why', { activity: name(activity()), time: time(why.at) }) }}</h3>
                  @if (why.cutoff) {
                    <p>{{ t('cutoff') }}</p>
                  }
                  <ul class="factors">
                    @for (f of why.factors; track f.factor) {
                      <li>
                        <span>{{ t('factors.' + f.factor) }}</span>
                        <span
                          >{{ format(f.value, f.unit.startsWith('mm') ? 1 : 0) }} {{ f.unit }}</span
                        >
                        <meter
                          [attr.aria-label]="t('factors.' + f.factor)"
                          min="0"
                          max="1"
                          low="0.34"
                          high="0.67"
                          optimum="1"
                          [value]="f.score ?? 0"
                        >
                          {{ format(f.score === null ? null : f.score * 100, 0) }}
                        </meter>
                      </li>
                    }
                  </ul>
                }
                <button
                  type="button"
                  class="mode"
                  [attr.aria-pressed]="scientific()"
                  (click)="scientific.set(!scientific())"
                >
                  {{ t('scientific') }}
                </button>
                @if (scientific() && loaded(); as data) {
                  @defer (on immediate) {
                    <mj-breakdown
                      [manifest]="manifest()"
                      [series]="data"
                      [activity]="activity()"
                      [frame]="frame()"
                      [point]="point()"
                      [lang]="lang()"
                    />
                    @if (compared(); as compared) {
                      <mj-model-comparison [compared]="compared" [day]="day()" [lang]="lang()" />
                    }
                  } @placeholder {
                    <p>{{ t('chartLoading') }}</p>
                  }
                }
                @if (!peak().isLoading()) {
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
                <mj-outlook
                  [days]="view.outlook"
                  [selected]="day()"
                  [lang]="lang()"
                  (picked)="picked.emit($event)"
                />
                <mj-revisions [runs]="revisions()" [day]="day()" [lang]="lang()" />
              </div>
              @if (loaded(); as data) {
                @defer (on viewport) {
                  <mj-meteogram
                    [series]="data"
                    [fields]="manifest().points?.fields ?? []"
                    [activity]="activity()"
                    [frame]="frame()"
                    [lang]="lang()"
                    [scientific]="scientific()"
                  />
                } @placeholder {
                  <p>{{ t('chartLoading') }}</p>
                }
              }
            </div>
            @if (peakView(); as peak) {
              <mj-peak-table [view]="peak" [lang]="lang()" />
            }
          }
        }

        @if (loaded()) {
          @defer (on viewport) {
            <mj-year-chart
              [lat]="point().lat"
              [lon]="point().lon"
              [activity]="activity()"
              [lang]="lang()"
            />
          } @placeholder {
            <span></span>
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
          [golden]="true"
        />
      </div>
    </section>
  `,
  styles: `
    /* a fogantyú és a fejléc a helyén marad, csak a tartalom görget */
    :host {
      display: flex;
      flex-direction: column;
    }
    section {
      display: flex;
      flex: 0 1 auto;
      flex-direction: column;
      min-block-size: 0;
    }
    /* minmax(0, …): a grafikonok fix széles vászna és a sok napos mátrix ne feszítse szét a panelt */
    .content,
    .body,
    .facts {
      grid-template-columns: minmax(0, 1fr);
    }
    .content {
      display: grid;
      gap: var(--mj-space-2);
      min-block-size: 0;
      overflow-y: auto;
    }
    header {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: space-between;
    }
    h2 {
      margin: 0;
      font: var(--mj-font-title);
    }
    h2:focus {
      outline: none;
    }
    h3 {
      margin: 0;
      font-size: 0.875rem;
    }
    small,
    .sun {
      color: var(--mj-text-muted);
      font-size: 0.75rem;
      font-weight: 400;
    }
    p {
      margin: 0;
    }
    .note {
      color: var(--mj-text-muted);
      font: var(--mj-font-small);
    }
    .body,
    .facts {
      display: grid;
      gap: var(--mj-space-2);
      align-content: start;
    }
    .start label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--mj-space-2);
    }
    .start select {
      min-block-size: var(--mj-touch-target);
      padding-inline: var(--mj-space-2);
      border: 1px solid transparent;
      border-radius: var(--mj-radius-s);
      background: var(--mj-glass);
      box-shadow: var(--mj-shadow-well);
      color: var(--mj-text);
      font: var(--mj-font-body);
    }
    .mode {
      min-block-size: var(--mj-touch-target);
      border: 0;
      border-radius: var(--mj-radius-s);
      background: var(--mj-glass);
      box-shadow: var(--mj-shadow-rim);
      color: var(--mj-text);
      font: var(--mj-font-small);
      cursor: pointer;
    }
    .mode[aria-pressed='true'] {
      background: var(--mj-accent);
      box-shadow: var(--mj-shadow-pressed);
      color: var(--mj-surface-raised);
    }
    .close {
      inline-size: var(--mj-touch-target);
      block-size: var(--mj-touch-target);
      padding: var(--mj-space-2);
      border: 0;
      background: none;
      color: var(--mj-text);
      cursor: pointer;
    }
    svg {
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    ul {
      display: grid;
      gap: var(--mj-space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: var(--mj-space-2);
    }
    .current {
      font-weight: 600;
    }
    .swatch {
      inline-size: var(--mj-space-4);
      block-size: var(--mj-space-4);
      border-radius: var(--mj-radius-full);
    }
    .factors li {
      grid-template-columns: 1fr auto 5rem;
    }
    meter {
      inline-size: 100%;
    }
  `,
})
export class PointPanel {
  readonly manifest = input.required<Manifest>();
  readonly point = input.required<LatLon>();
  /** A pont idősorai (a térképoldal tölti, a naptár is ebből dolgozik); `null`: tenger. */
  readonly series = input.required<Resource<PointSeries | null | undefined>>();
  /** A listás csúcs a pont közelében (csúcs-előrejelzés); `null`: nincs ilyen. */
  readonly peak = input.required<Resource<PeakSeries | null | undefined>>();
  /** A pont előrejelzése minden elérhető csomagból (a legjobb nap mátrixa). */
  readonly forecasts = input.required<readonly FavoriteForecast[]>();
  readonly frame = input.required<IndexLayer>();
  readonly activity = input.required<string>();
  readonly activities = input.required<readonly { id: string; name: string }[]>();
  readonly lang = input.required<string>();
  /** Mobilon a lap teljes magas. */
  readonly tall = input(false);
  /** Tudományos mód: az index boncolása a „miért” alatt. */
  readonly scientific = model(false);
  readonly closed = output();
  /** A fogantyú: 1 nagyobb, -1 kisebb lap. */
  readonly resized = output<1 | -1>();
  /** A mátrixban vagy az EPSgramon koppintott nap. */
  readonly picked = output<string>();

  private readonly clock = inject(Clock);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** A betöltött idősorok; hibánál a `value()` kivételt dobna, ezért előbb a `hasValue()`. */
  protected readonly loaded = computed(() => {
    const series = this.series();
    return series.hasValue() ? series.value() : null;
  });

  /** A csúcs idősorai; `null`, ha a pont nem listás csúcs. */
  private readonly summit = computed(() => {
    const peak = this.peak();
    return (peak.hasValue() && peak.value()) || null;
  });

  /** Ugyanazok a számok, mint a buborékban (csúcson a csúcsé). */
  protected readonly view = computed(() => {
    const series = this.loaded();
    return series
      ? ratedView(
          this.manifest(),
          series,
          this.summit(),
          this.frame(),
          this.activity(),
          this.point(),
        )
      : null;
  });

  private readonly losses = computed(() => {
    const series = this.loaded();
    return series && indexLosses(this.manifest(), series, this.activity(), this.point());
  });
  /** A kocka indexének boncolása; `null`: sötétben nincs mit magyarázni. */
  private readonly explained = computed(() => {
    const [series, losses] = [this.loaded(), this.losses()];
    return series && losses && frameBreakdown(losses, series, this.frame(), this.activity());
  });

  /** A tagok mediánja érezhetően jobb annál, ami a részletezett egyetlen futásból kijönne. */
  protected readonly raised = computed(() => {
    const members = this.losses()?.items.indexOf('members') ?? -1;
    return (this.explained()?.points[members] ?? 0) <= -NOTABLE;
  });
  /** A magyarázó mondatok: mi húzza le az indexet és mikor. */
  protected readonly reasons = computed(() => {
    const [series, losses, shown] = [this.loaded(), this.losses(), this.explained()];
    const fields = this.manifest().points?.fields ?? [];
    return (
      series &&
      losses &&
      shown &&
      reasons(shown).map(({ item, step, when, from, to }) => {
        const { variable } = losses.factors[item] ?? {};
        const unit = fields.find((f) => f.id === variable)?.unit;
        const value = (variable && series.values.get(variable)?.[step.k]) ?? null;
        return {
          id: losses.items[item]!,
          value: `${formatValue(value || 0, this.lang(), unit?.startsWith('mm') ? 1 : 0)} ${unit}`,
          when,
          from: this.time(new Date(from)),
          to: this.time(new Date(to)),
        };
      })
    );
  });

  protected readonly peakView = computed(() => {
    const series = this.summit();
    return series && peakView(this.manifest(), series, this.frame());
  });

  protected readonly day = computed(() => frameDay(this.frame()));
  protected readonly revisions = computed(() => {
    const series = this.loaded();
    return series ? dayRevisions(this.manifest(), series, this.activity(), this.day()) : [];
  });
  /** A nap a másik modellben is; `null`: arra a napra csak egy van. */
  protected readonly compared = computed(() => {
    const series = this.loaded();
    return series && modelDay(this.manifest(), series, this.activity(), this.day());
  });
  protected readonly sunshine = computed(() => {
    const series = this.loaded();
    return series ? sunshineHours(series, this.day(), this.point()) : null;
  });
  protected readonly uv = computed(() => {
    const series = this.loaded();
    return series ? uvMax(series, this.day(), this.point()) : null;
  });

  /** „Mikor induljak?”: a választható időtartamok és a legjobb indulás a kocka napján. */
  protected readonly lengths = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  protected readonly length = linkedSignal(
    () =>
      this.manifest().activities.find((a) => a.id === this.activity())?.daily?.best_window_hours ??
      4,
  );
  protected readonly worthNaming = worthNaming;
  protected readonly start = computed(() => {
    const view = this.view();
    return (
      view &&
      bestStart(
        this.manifest(),
        view.source,
        this.activity(),
        this.day(),
        this.length(),
        this.point(),
        this.clock.now(),
      )
    );
  });

  protected readonly subtitle = computed(() => pointSubtitle(this.point(), this.lang()));

  private readonly timeFormat = computed(() => clockFormat(this.lang()));

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  protected name(id: string): string {
    return this.activities().find((a) => a.id === id)?.name ?? id;
  }

  protected color(value: number | null): string {
    return value === null ? 'var(--mj-text-muted)' : indexColor(value);
  }

  protected format(value: number | null, digits: number): string {
    return value === null
      ? '–'
      : value.toLocaleString(this.lang(), { maximumFractionDigits: digits });
  }

  protected time(date: Date | null): string {
    return date ? this.timeFormat().format(date) : '–';
  }
}
