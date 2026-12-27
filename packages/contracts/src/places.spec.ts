import { describe, expect, it } from 'vitest';
import { PlaceNearestQuery, PlaceSearchQuery } from './places.js';

describe('PlaceSearchQuery', () => {
  it('coerces the query string and defaults the language', () => {
    expect(PlaceSearchQuery.parse({ q: ' kékes ', lat: '47.5', lon: '19' })).toEqual({
      q: 'kékes',
      lat: 47.5,
      lon: 19,
      lang: 'en',
    });
  });

  it('rejects too short text, unknown languages and a lone coordinate', () => {
    expect(PlaceSearchQuery.safeParse({ q: ' k ' }).success).toBe(false);
    expect(PlaceSearchQuery.safeParse({ q: 'kékes', lang: 'de' }).success).toBe(false);
    expect(PlaceSearchQuery.safeParse({ q: 'kékes', lat: '47.5' }).success).toBe(false);
    expect(PlaceSearchQuery.safeParse({ q: 'kékes', lat: '91', lon: '0' }).success).toBe(false);
  });
});

describe('PlaceNearestQuery', () => {
  it('needs both coordinates', () => {
    expect(PlaceNearestQuery.parse({ lat: '47.5', lon: '19' })).toEqual({
      lat: 47.5,
      lon: 19,
      lang: 'en',
    });
    expect(PlaceNearestQuery.safeParse({ lat: '47.5' }).success).toBe(false);
    expect(PlaceNearestQuery.safeParse({ lat: '91', lon: '0' }).success).toBe(false);
  });
});
