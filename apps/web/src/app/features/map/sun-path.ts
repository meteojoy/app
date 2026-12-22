import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { localDayBounds } from '../../core/time/local-day';
import { solarElevation, sunTimes } from '../point/sun';

// SVG-egységek; a doboz 9rem × 2.75rem, így egy egység kb. egy CSS-pixel (az angol
// „6:15 AM” feliratok is elférnek egymás mellett)
const WIDTH = 144;
const HORIZON_Y = 30;
const TOP_Y = 9; // az ív csúcsa; fölötte a delelési magasság felirata
const STEP_MINUTES = 10;
const DAY_MINUTES = 24 * 60;

export interface SunArc {
  /** SVG-útvonal a horizont feletti részről; üres, ha a nap nem kel fel. */
  path: string;
  /** A nap legnagyobb magassága fokban és a helye az íven. */
  peak: { x: number; y: number; elevation: number } | null;
  /** A napi csúcsra normált magasság → y. */
  y: (elevation: number) => number;
}

const xOf = (minutes: number) => (minutes / DAY_MINUTES) * WIDTH;

/**
 * A nap íve egy helyi napon (x: 0–24 óra a helyi éjféltől) a horizont felett, valódi napmagasságból (NOAA). A
 * függőleges skála a napi csúcsra normált, hogy télen is látsszon; a valódi magasságot a felirat adja.
 */
export function sunArc(day: string, lat: number, lon: number, timeZone?: string): SunArc {
  const [midnight] = localDayBounds(day, timeZone);
  const minutes = Array.from(
    { length: DAY_MINUTES / STEP_MINUTES + 1 },
    (_, k) => k * STEP_MINUTES,
  );
  const elevations = minutes.map((m) => solarElevation(new Date(midnight + m * 60_000), lat, lon));
  const max = Math.max(...elevations);
  const y = (e: number) => HORIZON_Y - (Math.max(e, 0) / Math.max(max, 1e-9)) * (HORIZON_Y - TOP_Y);
  if (max <= 0) return { path: '', peak: null, y };

  let path = '';
  elevations.forEach((e, k) => {
    const prev = elevations[k - 1];
    if (e <= 0) {
      // napnyugta: az ív a horizonton ér véget, a két minta között lineárisan
      if (prev !== undefined && prev > 0)
        path += `L${xOf(cross(minutes[k - 1]!, prev, minutes[k]!, e))} ${HORIZON_Y}`;
      return;
    }
    if (prev === undefined) path += `M${xOf(minutes[k]!)} ${y(e)}`;
    else if (prev <= 0)
      path += `M${xOf(cross(minutes[k - 1]!, prev, minutes[k]!, e))} ${HORIZON_Y}L${xOf(minutes[k]!)} ${y(e)}`;
    else path += `L${xOf(minutes[k]!)} ${y(e)}`;
  });
  const top = elevations.indexOf(max);
  return { path, peak: { x: xOf(minutes[top]!), y: TOP_Y, elevation: max }, y };
}

/** Ahol a magasság két minta között átlépi a 0-t (perc). */
function cross(m0: number, e0: number, m1: number, e1: number): number {
  return m0 + ((m1 - m0) * e0) / (e0 - e1);
}

/**
 * Napjárás-jelző a jelmagyarázat mellett: a térkép közepére a nap íve, napkelte és napnyugta, órás
 * nézetben a nap helyzete a csúszka időpontjában (lejátszáskor folyamatosan).
 */
@Component({
  selector: 'mj-sun-path',
  imports: [TranslocoDirective],
  template: `
    <svg
      *transloco="let t; prefix: 'map.sun'"
      [attr.viewBox]="'0 0 ' + width + ' 44'"
      role="img"
      [attr.aria-label]="label(t)"
    >
      <line class="horizon" x1="0" [attr.x2]="width" [attr.y1]="horizon" [attr.y2]="horizon" />
      <path class="arc" [attr.d]="arc().path" />
      @if (arc().peak; as peak) {
        <text class="peak" [attr.x]="peak.x" [attr.y]="peak.y - 2">
          {{ degrees(peak.elevation) }}
        </text>
      }
      @if (times(); as times) {
        @if (times.sunrise) {
          <text class="time start" x="0" y="42">↑{{ clock(times.sunrise) }}</text>
        }
        @if (times.sunset) {
          <text class="time end" [attr.x]="width" y="42">↓{{ clock(times.sunset) }}</text>
        }
      }
      @if (sun(); as sun) {
        <circle class="sun" [class.below]="sun.below" r="3.5" [attr.cx]="sun.x" [attr.cy]="sun.y" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      inline-size: 9rem;
      block-size: 2.75rem;
      overflow: visible;
    }
    .horizon {
      stroke: var(--mj-text-muted);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
    }
    .arc {
      fill: none;
      stroke: var(--mj-text);
      stroke-width: 1.25;
      vector-effect: non-scaling-stroke;
    }
    text {
      font: var(--mj-font-label);
      fill: var(--mj-text-muted);
      font-variant-numeric: tabular-nums;
    }
    .peak {
      text-anchor: middle;
    }
    .start {
      text-anchor: start;
    }
    .end {
      text-anchor: end;
    }
    .sun {
      fill: var(--mj-brand-sun);
      stroke: var(--mj-surface-raised);
      stroke-width: 1;
    }
    .sun.below {
      fill: var(--mj-surface-raised);
      stroke: var(--mj-text-muted);
    }
  `,
})
export class SunPath {
  /** A helyi nap, amelyre az ív szól. */
  readonly day = input.required<string>();
  readonly lat = input.required<number>();
  readonly lon = input.required<number>();
  /** Órás nézetben a csúszka időpontja; napi nézetben nincs napkorong. */
  readonly time = input<Date | null>(null);
  readonly lang = input.required<string>();

  protected readonly width = WIDTH;
  protected readonly horizon = HORIZON_Y;
  protected readonly arc = computed(() => sunArc(this.day(), this.lat(), this.lon()));
  protected readonly times = computed(() => sunTimes(this.day(), this.lat(), this.lon()));
  private readonly midnight = computed(() => localDayBounds(this.day())[0]);
  protected readonly sun = computed(() => {
    const time = this.time();
    if (!time) return null;
    const minutes = (time.getTime() - this.midnight()) / 60_000;
    if (minutes < 0 || minutes > DAY_MINUTES) return null;
    const elevation = solarElevation(time, this.lat(), this.lon());
    return { x: xOf(minutes), y: this.arc().y(elevation), below: elevation <= 0, elevation };
  });

  private readonly clockFormat = computed(
    () => new Intl.DateTimeFormat(this.lang(), { hour: 'numeric', minute: '2-digit' }),
  );

  protected clock(time: Date): string {
    return this.clockFormat().format(time);
  }

  protected degrees(value: number): string {
    return `${Math.round(value)}°`;
  }

  protected label(t: (key: string, params?: Record<string, unknown>) => string): string {
    const { sunrise, sunset, daylightMinutes } = this.times();
    const day =
      sunrise && sunset
        ? t('label', {
            sunrise: this.clock(sunrise),
            sunset: this.clock(sunset),
            max: this.degrees(this.arc().peak?.elevation ?? 0),
          })
        : t(daylightMinutes > 0 ? 'polarDay' : 'polarNight');
    const sun = this.sun();
    return sun ? `${day} ${t('now', { elevation: this.degrees(sun.elevation) })}` : day;
  }
}
