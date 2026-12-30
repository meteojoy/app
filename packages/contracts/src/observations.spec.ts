import { describe, expect, it } from 'vitest';
import { ObservationInput } from './observations.js';

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const input = {
  activity: 'hiking',
  lat: 47.87264,
  lon: 20.00798,
  start: at(-6),
  end: at(-2),
  rating: 72,
};

describe('ObservationInput', () => {
  it('fills the defaults, rounds the place to about 100 m and drops repeated phenomena', () => {
    expect(ObservationInput.parse({ ...input, phenomena: ['sun', 'wind', 'sun'] })).toEqual({
      ...input,
      lat: 47.873,
      lon: 20.008,
      place: '',
      phenomena: ['sun', 'wind'],
      note: '',
    });
  });

  it.each([
    ['an end before the start', { end: at(-7) }],
    ['more than a day', { start: at(-30) }],
    ['the future', { end: at(2) }],
    ['a mistyped year', { start: '0202-06-01T08:00:00Z', end: '0202-06-01T12:00:00Z' }],
    ['a rating off the scale', { rating: 101 }],
    ['an activity that is not an id', { activity: '<b>' }],
    ['an unknown phenomenon', { phenomena: ['frogs'] }],
  ])('refuses %s', (_, change) => {
    expect(ObservationInput.safeParse({ ...input, ...change }).success).toBe(false);
  });
});
