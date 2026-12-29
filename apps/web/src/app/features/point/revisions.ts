import { Component, computed, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { indexColor } from '../map/legend';
import type { DayRevision } from './point-view';

/**
 * Hogyan változott a kiválasztott nap indexe az elmúlt öt nap előrejelzéseiben: futásonként egy
 * oszlop, a térkép színskáláján, a végén a mostani. A mondat ugyanezt mondja el, a képernyőolvasó
 * azt olvassa. Amíg nincs legalább két futás (index-verzióváltás után), nem látszik.
 */
@Component({
  selector: 'mj-revisions',
  imports: [TranslocoDirective],
  template: `
    @if (view(); as view) {
      <figure *transloco="let t; prefix: 'map.point.revisions'">
        <figcaption>{{ t('title', { day: view.day }) }}</figcaption>
        <div class="chart">
          <div class="plot" aria-hidden="true">
            <svg viewBox="0 0 100 100" [attr.preserveAspectRatio]="'none'">
              <polyline [attr.points]="view.line" />
            </svg>
            @for (c of view.columns; track c.run) {
              <span
                class="dot"
                [class.now]="$last"
                [style.inset-inline-start.%]="c.x"
                [style.inset-block-end.%]="c.value"
                [style.background]="c.color"
              ></span>
            }
          </div>
          <ol>
            @for (c of view.columns; track c.run) {
              <li [class.now]="$last">
                <span class="value">{{ c.value }}</span>
                <span class="label">{{ c.label }}</span>
              </li>
            }
          </ol>
        </div>
        <p>
          {{ t('range', view) }}
          {{
            t(view.change > 0 ? 'up' : view.change < 0 ? 'down' : 'same', { points: view.points })
          }}
        </p>
      </figure>
    }
  `,
  styles: `
    figure {
      margin: 0;
    }
    figcaption,
    p {
      margin: 0;
      color: var(--mj-text-muted);
      font: var(--mj-font-small);
    }
    .chart {
      padding-block-start: var(--mj-space-1);
      border-radius: var(--mj-radius-s);
      background: var(--mj-surface-raised);
    }
    /* hajszálvonalak 0-nál, 50-nél és 100-nál, mint a következő napok sávjain */
    .plot {
      position: relative;
      block-size: 3.5rem;
      background:
        linear-gradient(var(--mj-chart-grid) 0 0) top / 100% 1px no-repeat,
        linear-gradient(var(--mj-chart-grid) 0 0) center / 100% 1px no-repeat,
        linear-gradient(var(--mj-chart-grid) 0 0) bottom / 100% 1px no-repeat;
    }
    svg {
      position: absolute;
      inline-size: 100%;
      block-size: 100%;
    }
    polyline {
      fill: none;
      stroke: var(--mj-text-muted);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
    }
    .dot {
      position: absolute;
      inline-size: var(--mj-space-2);
      block-size: var(--mj-space-2);
      border-radius: var(--mj-radius-full);
      box-shadow: 0 0 0 1px var(--mj-text-muted);
      translate: -50% 50%;
    }
    /* a mostani előrejelzés: ez a szám áll a térképen */
    .dot.now {
      box-shadow:
        0 0 0 1px var(--mj-surface-raised),
        0 0 0 3px var(--mj-text);
    }
    ol {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      justify-items: center;
      color: var(--mj-text-muted);
      font: var(--mj-font-small);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .label {
      min-block-size: 1lh;
    }
    .value,
    .now {
      color: var(--mj-text);
    }
    .now {
      font-weight: 600;
    }
  `,
})
export class Revisions {
  readonly runs = input.required<readonly DayRevision[]>();
  /** A nap, amelyről az előrejelzések szólnak (YYYY-MM-DD). */
  readonly day = input.required<string>();
  readonly lang = input.required<string>();

  protected readonly view = computed(() => {
    const runs = this.runs();
    if (runs.length < 2) return null;
    const weekday = (style: 'short' | 'long', at: string) =>
      new Intl.DateTimeFormat(this.lang(), { weekday: style, timeZone: 'UTC' }).format(
        new Date(at),
      );
    const columns = runs.map(({ run, value }, k) => {
      const label = weekday('short', run);
      const before = runs[k - 1];
      return {
        run,
        x: ((k + 0.5) / runs.length) * 100,
        value: Math.round(value),
        color: indexColor(value),
        // egy napon két futás van: a nap neve csak az elsőnél
        label: before && weekday('short', before.run) === label ? '' : label,
      };
    });
    const values = columns.map((c) => c.value);
    const change = values.at(-1)! - values.at(-2)!;
    return {
      day: weekday('long', this.day()),
      columns,
      line: columns.map((c) => `${c.x},${100 - c.value}`).join(' '),
      count: runs.length,
      low: Math.min(...values),
      high: Math.max(...values),
      change,
      points: Math.abs(change),
    };
  });
}
