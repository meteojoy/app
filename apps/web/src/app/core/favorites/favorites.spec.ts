import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Favorites, parseFavorites } from './favorites';

const KEKES = { lat: 47.873, lon: 20.008, name: 'Kékes', elevation: 1014 };
const PECS = { lat: 46.076, lon: 18.228, near: 'Pécs' };

describe('parseFavorites', () => {
  it('keeps the places and drops everything else', () => {
    const raw = JSON.stringify([KEKES, null, 7, { lat: 'x', lon: 1 }, { lat: 91, lon: 0 }, PECS]);
    expect(parseFavorites(raw)).toEqual([KEKES, PECS]);
    expect(parseFavorites(JSON.stringify([{ ...KEKES, name: { a: 1 } }]))).toEqual([]);
  });

  it('is empty when nothing usable is stored', () => {
    for (const raw of [null, '', '{', '{}', 'null']) expect(parseFavorites(raw)).toEqual([]);
  });
});

describe('Favorites', () => {
  beforeEach(() => localStorage.clear());

  it('adds and removes a place and remembers it', () => {
    const favorites = TestBed.inject(Favorites);
    favorites.toggle(KEKES);
    favorites.toggle(PECS);
    expect(favorites.has({ lat: 47.8731, lon: 20.0079 })).toBe(true);

    TestBed.resetTestingModule();
    const reopened = TestBed.inject(Favorites);
    expect(reopened.list()).toEqual([KEKES, PECS]);
    reopened.toggle({ lat: KEKES.lat, lon: KEKES.lon });
    expect(reopened.list()).toEqual([PECS]);
  });

  it('follows the changes of another tab', () => {
    const favorites = TestBed.inject(Favorites);
    localStorage.setItem('mj-favorites', JSON.stringify([PECS]));
    dispatchEvent(new StorageEvent('storage', { key: 'mj-favorites' }));
    expect(favorites.list()).toEqual([PECS]);
  });
});
