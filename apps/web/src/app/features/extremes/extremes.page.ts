import { httpResource } from '@angular/common/http';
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
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import type { ExtremeId, ExtremePlace, Extremes } from '@meteojoy/contracts';
import { RunService, checked } from '../../core/data/run.service';
import type { Lang } from '../../core/i18n/i18n';
import { clockFormat } from '../../core/time/local-day';
import { SheetHandle } from '../../core/ui/sheet-handle';
import { MapHost, type MapPanel } from '../map/map-host';
import { DayBand } from '../trips/day-band';
import { addRankMarkers } from '../trips/rank-markers';
import { Sheet } from '../trips/sheet';
import {
  GROUPS,
  type RecordStyle,
  WHOLE_MAP,
  areaOf,
  bestAndWorst,
  countryOptions,
  formatNumber,
  startCountry,
} from './extremes';

/** A szerződés verziója (`EXTREMES_SCHEMA_VERSION`); a Zod nem kerül a csomagba. */
const EXTREMES_VERSION = 1;

/** A kiválasztott ország: a panel újranyitásakor megmarad. */
const chosen = signal<string | undefined>(undefined);

/**
 * „Legek”: a következő napok szélső értékei egy ország települései között. A kinyitott sor három
 * helye számozott jelölőként a térképen is látszik. Állapota az URL-ben: `/extremes?c=HU`.
 */
@Component({
  selector: 'mj-extremes-page',
  imports: [DayBand, RouterLink, SheetHandle, TranslocoDirective],
  templateUrl: './extremes.page.html',
  styleUrls: [
    '../../core/ui/panel.scss',
    '../../core/ui/form.scss',
    '../trips/trips.page.scss',
    './extremes.page.scss',
  ],
  host: { '[attr.data-sheet]': 'sheet.size()' },
})
export default class ExtremesPage implements MapPanel {
  /** URL-paraméter: az ország kódja vagy `all`; csak a kezdőállapotot adja. */
  readonly c = input<string>();

  readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly map = inject(MapHost);
  private readonly run = inject(RunService);
  private readonly transloco = inject(TranslocoService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly sheet = new Sheet();
  protected readonly groups = GROUPS;
  protected readonly wholeMap = WHOLE_MAP;

  protected readonly file = computed(() =>
    this.map.manifest()?.extremes?.find((f) => f.activity === this.map.activity()),
  );
  protected readonly extremes = httpResource(
    () => {
      const file = this.file();
      return file && `${this.run.baseUrl}${file.path}`;
    },
    { parse: checked<Extremes>(EXTREMES_VERSION) },
  );
  protected readonly data = computed(() =>
    this.extremes.hasValue() ? this.extremes.value() : undefined,
  );

  /** Új futásnál marad a választás, ha az országról abban is van adat. */
  protected readonly country = linkedSignal<Extremes | undefined, string | undefined>({
    source: this.data,
    computation: (data, previous) =>
      data &&
      startCountry(
        data,
        [previous?.value, untracked(this.c), untracked(chosen)],
        [untracked(this.map.lang), navigator.language],
      ),
  });
  protected readonly countries = computed(() => {
    const data = this.data();
    return data ? countryOptions(data, this.map.lang()) : [];
  });
  protected readonly countryName = computed(
    () => this.countries().find(({ code }) => code === this.country())?.name,
  );
  protected readonly area = computed(() => {
    const data = this.data();
    const country = this.country();
    return data && country ? areaOf(data, country) : undefined;
  });

  /** A kinyitott sor; országváltáskor nyitva marad, hogy az országok összevethetők legyenek. */
  protected readonly open = signal<ExtremeId | undefined>(undefined);
  private readonly openStyle = computed(() =>
    GROUPS.flatMap((g) => g.records).find(({ id }) => id === this.open()),
  );
  private readonly podium = computed(() => {
    const id = this.open();
    return (id && this.area()?.records[id]) ?? [];
  });

  /** Az időszak: „dec. 29. – jan. 3.”. */
  protected readonly period = computed(() => {
    const days = this.data()?.days;
    if (!days) return '';
    return new Intl.DateTimeFormat(this.map.lang(), {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).formatRange(new Date(days[0]!), new Date(days.at(-1)!));
  });
  protected readonly bestAndWorst = computed(() => {
    const days = this.data()?.days;
    const found = bestAndWorst(this.area()?.index ?? []);
    return days && found && { best: this.day(days[found[0]]!), worst: this.day(days[found[1]]!) };
  });
  protected readonly contrast = computed(() => {
    const contrast = this.area()?.contrast;
    if (!contrast) return undefined;
    const celsius = { unit: 'celsius', digits: 1 } as const;
    const { warm, cold, time } = contrast;
    return {
      difference: this.value(warm.value - cold.value, celsius),
      text: this.transloco.translate<string>('extremes.contrastText', {
        warm: this.name(warm),
        warmValue: this.value(warm.value, celsius),
        cold: this.name(cold),
        coldValue: this.value(cold.value, celsius),
        time: clockFormat(this.map.lang(), {
          weekday: 'long',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(time)),
      }),
    };
  });

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
    // az URL-t a térképoldal írja; bezáráskor a panel paramétere eltűnik
    effect(() => {
      const country = this.country();
      if (country) this.map.setParams({ c: country });
    });
    inject(DestroyRef).onDestroy(() => this.map.setParams({ c: undefined }));

    effect((onCleanup) => {
      const map = this.map.mapInstance();
      const style = this.openStyle();
      if (!map || !style) return;
      const places = this.podium().map((place, i) => ({
        lat: place.lat,
        lon: place.lon,
        label: this.transloco.translate<string>('extremes.marker', {
          rank: i + 1,
          place: this.name(place),
          value: this.value(place.value, style),
        }),
        pick: () => this.show(place),
      }));
      onCleanup(addRankMarkers(map, places));
    });
    // a kinyitott sor helyei a térkép szabad részébe kerülnek
    const injector = inject(Injector);
    effect(() => {
      const places = this.podium();
      if (!places.length || !this.map.mapInstance()) return;
      afterNextRender(() => this.map.fit(places), { injector });
    });
  }

  protected pick(event: Event): void {
    const country = (event.target as HTMLSelectElement).value;
    chosen.set(country);
    this.country.set(country);
  }

  protected toggle(id: ExtremeId): void {
    this.open.update((open) => (open === id ? undefined : id));
  }

  /** A hely a térképen, az érték napján; mobilon a lap félreáll. */
  protected show(place: ExtremePlace): void {
    const name = place.name[this.map.lang() as Lang];
    this.map.show({ lat: place.lat, lon: place.lon, name }, place.day);
    if (!this.map.desktop()) this.sheet.size.set('peek');
  }

  /** A hely neve; az egész térképen az országával. */
  protected name(place: ExtremePlace): string {
    const name = place.name[this.map.lang() as Lang];
    if (this.country() !== WHOLE_MAP) return name;
    const country = this.countries().find(({ code }) => code === place.country)?.name;
    return country ? `${name} (${country})` : name;
  }

  protected value(value: number, style: Pick<RecordStyle, 'unit'> & Partial<RecordStyle>): string {
    return this.transloco.translate<string>(`extremes.units.${style.unit}`, {
      value: formatNumber(value, this.map.lang(), style),
      total: this.data()?.days.length,
    });
  }

  /** A nap neve: a hat napban minden hétköznap egyszer szerepel. */
  protected day(date: string): string {
    return new Intl.DateTimeFormat(this.map.lang(), { weekday: 'long', timeZone: 'UTC' }).format(
      new Date(date),
    );
  }
}
