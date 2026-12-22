import { httpResource } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { Place } from '@meteojoy/contracts';
import { TranslocoDirective } from '@jsverse/transloco';
import { type SearchQuery, parsePlaces, placeSearchRequest } from '../../core/places/photon';

const DEBOUNCE_MS = 250;
const MIN_LENGTH = 2;

/** Helykereső (ARIA combobox): gépelés közben találatlista, nyilakkal és Enterrel is választható. */
@Component({
  selector: 'mj-place-search',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t; prefix: 'map.search'">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6" />
        <path d="M16 16l4 4" />
      </svg>
      <input
        #input
        type="search"
        role="combobox"
        aria-autocomplete="list"
        autocomplete="off"
        enterkeyhint="search"
        [attr.aria-label]="t('label')"
        [attr.placeholder]="t('placeholder')"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="listId"
        [attr.aria-activedescendant]="active() >= 0 ? listId + '-' + active() : null"
        [value]="text()"
        (input)="type(input.value)"
        (keydown)="key($event)"
        (focus)="open.set(places().length > 0)"
        (blur)="open.set(false)"
      />
      <ul role="listbox" [id]="listId" [attr.aria-label]="t('results')" [hidden]="!open()">
        @for (place of places(); track place.id; let i = $index) {
          <!-- combobox-minta: a billentyűzetet a beviteli mező kezeli (aria-activedescendant) -->
          <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
          <li
            role="option"
            [id]="listId + '-' + i"
            [attr.aria-selected]="i === active()"
            (mousedown)="$event.preventDefault()"
            (click)="pick(place)"
          >
            <span class="name">{{ place.name }}</span>
            <span class="detail">{{ place.detail }}</span>
          </li>
        }
      </ul>
      <p class="visually-hidden" role="status">
        @if (results.error()) {
          {{ t('error') }}
        } @else if (searched() && !results.isLoading()) {
          {{ places().length ? t('count', { count: places().length }) : t('none') }}
        }
      </p>
    </ng-container>
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      align-items: center;
    }
    .icon {
      position: absolute;
      z-index: 1; /* a mező backdrop-filtere saját réteget nyit, az ikon e fölött maradjon */
      inset-inline-start: var(--mj-space-3);
      inline-size: 1.25rem;
      block-size: 1.25rem;
      fill: none;
      stroke: var(--mj-text-muted);
      stroke-width: 2;
      stroke-linecap: round;
      pointer-events: none;
    }
    input {
      inline-size: 100%;
      min-block-size: var(--mj-touch-target);
      padding-inline: calc(var(--mj-space-3) * 2 + 1.25rem) var(--mj-space-3);
      border: 1px solid transparent; /* a szélét az üveg pereme rajzolja; nagy kontrasztú módban látszik */
      border-radius: var(--mj-radius-m);
      background: var(--mj-glass);
      backdrop-filter: var(--mj-glass-filter);
      box-shadow: var(--mj-shadow-1);
      color: var(--mj-text);
      font: var(--mj-font-body);
    }
    ul {
      position: absolute;
      inset-block-start: calc(100% + var(--mj-space-1));
      inset-inline: 0;
      z-index: 1;
      max-block-size: 60dvh;
      overflow-y: auto;
      margin: 0;
      padding: var(--mj-space-1);
      border-radius: var(--mj-radius-m);
      background: var(--mj-glass);
      backdrop-filter: var(--mj-glass-filter);
      box-shadow: var(--mj-shadow-1);
      list-style: none;
    }
    li {
      display: grid;
      min-block-size: var(--mj-touch-target);
      align-content: center;
      padding: var(--mj-space-1) var(--mj-space-3);
      border-radius: var(--mj-radius-s);
      cursor: pointer;
    }
    li[aria-selected='true'],
    li:hover {
      background: color-mix(in srgb, var(--mj-accent) 12%, transparent);
    }
    .detail {
      color: var(--mj-text-muted);
      font-size: 0.75rem;
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class PlaceSearch {
  /** A térkép közepe: a közeli találatok előrébb kerülnek (keresés közbeni mozgatás nem indít új kérést). */
  readonly near = input.required<SearchQuery['near']>();
  readonly bounds = input.required<SearchQuery['bounds']>();
  readonly lang = input.required<string>();
  readonly picked = output<Place>();

  protected readonly listId = `mj-places-${nextId++}`;
  protected readonly text = signal('');
  /** A begépelt szöveg kis késleltetéssel: nem indul kérés minden leütésre. */
  private readonly query = signal('');
  protected readonly searched = computed(() => this.query().trim().length >= MIN_LENGTH);
  protected readonly results = httpResource<Place[]>(
    () => {
      const text = this.query().trim();
      if (text.length < MIN_LENGTH) return undefined;
      const lang = this.lang();
      return untracked(() =>
        placeSearchRequest({ text, near: this.near(), bounds: this.bounds(), lang }),
      );
    },
    { parse: parsePlaces, defaultValue: [] },
  );
  protected readonly places = computed(() =>
    this.searched() && this.results.hasValue() ? this.results.value() : [],
  );
  protected readonly open = linkedSignal(() => this.places().length > 0);
  protected readonly active = linkedSignal<Place[], number>({
    source: this.places,
    computation: () => -1,
  });

  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected type(value: string): void {
    this.text.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.query.set(value), DEBOUNCE_MS);
  }

  protected key(event: KeyboardEvent): void {
    const count = this.places().length;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!count) return;
        event.preventDefault();
        this.open.set(true);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        // körbe jár: -1 (a beviteli mező) → 0 … count − 1 → -1
        this.active.update((i) => ((i + 1 + step + count + 1) % (count + 1)) - 1);
        return;
      }
      case 'Enter': {
        const place = this.places()[Math.max(this.active(), 0)];
        if (place) {
          event.preventDefault();
          this.pick(place);
        }
        return;
      }
      case 'Escape':
        if (this.open()) {
          event.stopPropagation();
          this.open.set(false);
        } else {
          this.type('');
        }
    }
  }

  protected pick(place: Place): void {
    this.text.set(place.name);
    this.open.set(false);
    this.picked.emit(place);
  }
}

let nextId = 0;
