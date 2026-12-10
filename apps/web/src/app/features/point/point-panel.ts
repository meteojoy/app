import {
  Component,
  type ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  resource,
  viewChild,
} from '@angular/core';
import type { Manifest } from '@meteojoy/contracts';
import { TranslocoDirective } from '@jsverse/transloco';
import { RunService } from '../../core/data/run.service';
import type { IndexLayer } from '../map/frames';
import { pointView } from './point-view';
import { sunTimes } from './sun';

export interface LatLon {
  lat: number;
  lon: number;
}

const STOPS = [0, 25, 50, 75, 100];

/** Az index színe ugyanabból a tokenskálából, amiből a térkép színtextúrája készül (sRGB-ben keverve). */
export function indexColor(value: number): string {
  const v = Math.min(Math.max(value, 0), 100);
  const i = Math.min(Math.floor(v / 25), 3);
  const t = (v - STOPS[i]!) / 25;
  return `color-mix(in srgb, var(--mj-index-${STOPS[i]}) ${Math.round((1 - t) * 100)}%, var(--mj-index-${STOPS[i + 1]}))`;
}

/** A kattintott pont panelje: minden tevékenység indexe a térkép kockájára, a legjobb ablak, a „miért” és a nap. */
@Component({
  selector: 'mj-point-panel',
  imports: [TranslocoDirective],
  host: { '(keydown.escape)': 'closed.emit()' },
  template: `
    <section *transloco="let t; prefix: 'map.point'" [attr.aria-label]="t('title')">
      <header>
        <h2 #heading tabindex="-1">
          {{ t('title') }} <small>{{ coordinates() }}</small>
        </h2>
        <button type="button" class="close" [attr.aria-label]="t('close')" (click)="closed.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      @if (series.error()) {
        <p role="alert">{{ t('error') }}</p>
      } @else if (series.isLoading()) {
        <p role="status">{{ t('loading') }}</p>
      } @else if (!view()) {
        <p>{{ t('noData') }}</p>
      } @else if (view(); as view) {
        @if (view.premium) {
          <p>{{ t('premium') }}</p>
        } @else {
          <ul class="activities">
            @for (a of view.activities; track a.id) {
              <li [class.current]="a.id === activity()">
                <span class="swatch" aria-hidden="true" [style.background]="color(a.value)"></span>
                <span>{{ name(a.id) }}</span>
                <strong>{{ format(a.value, 0) }}</strong>
              </li>
            }
          </ul>
          @if (view.best; as best) {
            <p>{{ t('best', { time: time(best.start), value: format(best.value, 0) }) }}</p>
          }
          @if (view.why; as why) {
            <h3>{{ t('why', { activity: name(activity()), time: time(why.at) }) }}</h3>
            @if (why.cutoff) {
              <p>{{ t('cutoff') }}</p>
            }
            <ul class="factors">
              @for (f of why.factors; track f.factor) {
                <li>
                  <span>{{ t('factors.' + f.factor) }}</span>
                  <span>{{ format(f.value, f.unit === 'mm/h' ? 1 : 0) }} {{ f.unit }}</span>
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
        }
      }

      <p class="sun">
        @if (sun(); as sun) {
          @if (sun.sunrise || sun.sunset) {
            {{ t('sunrise') }} {{ time(sun.sunrise) }} · {{ t('sunset') }} {{ time(sun.sunset) }}
          } @else {
            {{ sun.daylightMinutes > 0 ? t('polarDay') : t('polarNight') }}
          }
        }
      </p>
    </section>
  `,
  styles: `
    section {
      display: grid;
      gap: var(--mj-space-2);
    }
    header {
      display: flex;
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
  readonly frame = input.required<IndexLayer>();
  readonly activity = input.required<string>();
  readonly activities = input.required<readonly { id: string; name: string }[]>();
  readonly lang = input.required<string>();
  readonly closed = output();

  private readonly run = inject(RunService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** Csak az ingyenes csomagot kérjük; a premium kockákon a nézet jelzi, hogy nincs benne. */
  protected readonly series = resource({
    params: () => {
      const points = this.manifest().points;
      const pack = points?.packs.find((p) => p.access === 'free');
      return points && pack ? { points, pack, ...this.point() } : undefined;
    },
    loader: ({ params: { points, pack, lat, lon } }) =>
      this.run.pointReader.at(points, pack, lat, lon),
  });

  protected readonly view = computed(() => {
    const series = this.series.value();
    return series ? pointView(this.manifest(), series, this.frame(), this.activity()) : null;
  });

  protected readonly sun = computed(() => {
    const { time } = this.frame();
    const day = time.type === 'day' ? time.date : time.valid.slice(0, 10);
    return sunTimes(day, this.point().lat, this.point().lon);
  });

  protected readonly coordinates = computed(() => {
    const { lat, lon } = this.point();
    return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  });

  private readonly timeFormat = computed(
    () => new Intl.DateTimeFormat(this.lang(), { hour: '2-digit', minute: '2-digit' }),
  );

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
