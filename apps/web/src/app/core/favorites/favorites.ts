import { DestroyRef, Service, inject, signal } from '@angular/core';

/** Egy kedvenc hely, ahogy a buborék a mentéskor mutatta. */
export interface Favorite {
  lat: number;
  lon: number;
  name?: string;
  /** A legközelebbi település neve, ha a helynek nincs saját neve. */
  near?: string;
  /** Csúcs magassága, méter. */
  elevation?: number;
}

const STORAGE_KEY = 'mj-favorites';

/** Három tizedes (~100 m), mint a térképen választott ponté. */
export const favoriteKey = ({ lat, lon }: { lat: number; lon: number }): string =>
  `${lat.toFixed(3)},${lon.toFixed(3)}`;

/** A tárhely tartalmát más is átírhatta: ami nem hely, kimarad. */
export function parseFavorites(raw: string | null): Favorite[] {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  return Array.isArray(data) ? data.filter(isFavorite) : [];
}

function isFavorite(value: unknown): value is Favorite {
  if (typeof value !== 'object' || value === null) return false;
  const { lat, lon, name, near, elevation } = value as Record<keyof Favorite, unknown>;
  const coordinate = (x: unknown, limit: number) =>
    typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= limit;
  return (
    coordinate(lat, 90) &&
    coordinate(lon, 180) &&
    [name, near].every((text) => text === undefined || typeof text === 'string') &&
    (elevation === undefined || typeof elevation === 'number')
  );
}

/** A kedvenc helyek; csak ezen az eszközön, a böngésző tárhelyén vannak meg (ADR-0023). */
@Service()
export class Favorites {
  private readonly places = signal(read());
  /** A mentés sorrendjében. */
  readonly list = this.places.asReadonly();

  constructor() {
    // egy másik lapon mentett hely itt is megjelenik, és a következő mentés nem írja felül
    const sync = ({ key }: StorageEvent) => {
      if (key === STORAGE_KEY || key === null) this.places.set(read());
    };
    addEventListener('storage', sync);
    inject(DestroyRef).onDestroy(() => removeEventListener('storage', sync));
  }

  has(place: { lat: number; lon: number }): boolean {
    const key = favoriteKey(place);
    return this.places().some((p) => favoriteKey(p) === key);
  }

  /** Felveszi a helyet, vagy ha már benne van, kiveszi. */
  toggle({ lat, lon, name, near, elevation }: Favorite): void {
    const key = favoriteKey({ lat, lon });
    this.places.update((places) =>
      this.has({ lat, lon })
        ? places.filter((p) => favoriteKey(p) !== key)
        : [...places, { lat, lon, name, near, elevation }],
    );
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.places()));
    } catch {
      // letiltott vagy megtelt tárhely: a lap bezárásáig marad meg
    }
  }
}

function read(): Favorite[] {
  try {
    return parseFavorites(localStorage.getItem(STORAGE_KEY));
  } catch {
    return []; // letiltott tárhely
  }
}
