import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormField, form, maxLength } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import type { Phenomenon } from '@meteojoy/contracts';
import { Account } from '../../core/account/account';
import { localDay } from '../../core/time/local-day';
import { MapHost, type MapPanel } from '../map/map-host';
import { pointSubtitle } from '../point/point-panel';
import { LocateButton } from '../search/locate-button';
import { PlaceSearch } from '../search/place-search';
import { TIMES, defaultTimes, observationWindow } from './observation-window';
import { PhenomenonIcon } from './phenomenon-icon';
import { RatingGauge } from './rating-gauge';
import { SignIn } from './sign-in';

/** A szerződés `Phenomenon` értékei csoportokban; a Zod nem kerül a csomagba. */
const PHENOMENA: readonly { id: string; items: readonly Phenomenon[] }[] = [
  { id: 'sky', items: ['sun', 'partly', 'cloud'] },
  {
    id: 'clouds',
    items: [
      'cirrus',
      'cirrostratus',
      'altocumulus',
      'altostratus',
      'cumulus',
      'stratocumulus',
      'stratus',
      'nimbostratus',
      'cumulonimbus',
      'cloud-sea',
    ],
  },
  { id: 'weather', items: ['fog', 'rain', 'snow', 'thunder', 'wind', 'ice'] },
];

type Problem = 'place' | 'rating' | 'incomplete' | 'order' | 'future' | 'tooMany' | 'failed';

/**
 * Észlelés beküldése: mennyire felelt meg az idő a tevékenységhez a keresett (vagy a térképen
 * kiválasztott) helyen.
 * Ebből lesznek a valós napok az index és a zivatar esélyének kalibrálásához.
 */
@Component({
  selector: 'mj-observe-page',
  imports: [
    FormField,
    LocateButton,
    PhenomenonIcon,
    PlaceSearch,
    RatingGauge,
    RouterLink,
    SignIn,
    TranslocoDirective,
  ],
  templateUrl: './observe.page.html',
  styleUrls: ['../../core/ui/panel.scss', '../../core/ui/form.scss', './observe.page.scss'],
})
export default class ObservePage implements MapPanel {
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly map = inject(MapHost);
  protected readonly account = inject(Account);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly times = TIMES;
  protected readonly phenomena = PHENOMENA;

  /** A térkép napja, ha már nem jövőbeli, különben a mai. */
  private readonly today = localDay(Date.now());
  private readonly firstDay = [untracked(this.map.day), this.today].sort()[0] ?? this.today;
  protected readonly model = signal({
    day: this.firstDay,
    ...defaultTimes(this.firstDay, new Date()),
    rating: null as number | null,
    note: '',
  });
  protected readonly observeForm = form(this.model, (p) => maxLength(p.note, 500)); // mint a szerződésben
  protected readonly seen = signal<readonly Phenomenon[]>([]);
  protected readonly busy = signal(false);
  protected readonly problem = signal<Problem | null>(null);
  /** Mentés után látszik, az űrlap következő módosításáig. */
  protected readonly saved = linkedSignal({
    source: () => [this.model().rating, this.seen()] as const,
    computation: () => false,
  });

  /** A keresés a térkép közepe felé súlyoz. */
  protected readonly near = computed(() => this.map.mapCenter() ?? { lat: 47.5, lon: 15 });
  protected readonly subtitle = computed(() => {
    const point = this.map.point();
    return point ? pointSubtitle(point, this.map.lang()) : '';
  });

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
  }

  protected toggle(id: Phenomenon): void {
    this.seen.update((seen) =>
      seen.includes(id) ? seen.filter((other) => other !== id) : [...seen, id],
    );
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const point = this.map.point();
    const activity = this.map.activity();
    const { day, from, to, rating, note } = this.model();
    const window = observationWindow(day, from, to, new Date());
    if (!point || !activity) return this.problem.set('place');
    if (typeof window === 'string') return this.problem.set(window);
    if (rating === null) return this.problem.set('rating');

    this.problem.set(null);
    this.busy.set(true);
    try {
      await this.account.observe({
        activity,
        lat: point.lat,
        lon: point.lon,
        place: (point.name ?? point.near ?? '').slice(0, 100),
        ...window,
        rating,
        phenomena: [...this.seen()],
        note,
      });
      this.model.update((model) => ({ ...model, rating: null, note: '' }));
      this.seen.set([]);
      this.saved.set(true);
    } catch (error) {
      const { status } = error as { status?: number };
      this.problem.set(status === 429 ? 'tooMany' : 'failed');
    } finally {
      this.busy.set(false);
    }
  }
}
