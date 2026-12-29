import type { AreaExtremes, Extremes } from '@meteojoy/contracts';
import { describe, expect, it } from 'vitest';
import en from '../../../../public/i18n/en.json';
import {
  GROUPS,
  WHOLE_MAP,
  bestAndWorst,
  countryOptions,
  formatNumber,
  startCountry,
} from './extremes';

const place = {
  name: { hu: 'x', en: 'x' },
  country: 'HU',
  lat: 47,
  lon: 19,
  value: 1,
};
const area: AreaExtremes = {
  index: [50],
  contrast: { time: '2026-12-22T12:00:00Z', warm: place, cold: place },
  records: {},
};
const DATA: Extremes = {
  schema_version: 1,
  run_id: '2026122200',
  activity: 'hiking',
  days: ['2026-12-22'],
  all: area,
  countries: { AT: area, HU: area, SK: area },
};

describe('startCountry', () => {
  it('takes the first known wish, then the country of a language', () => {
    expect(startCountry(DATA, [undefined, 'SK'], ['hu'])).toBe('SK');
    expect(startCountry(DATA, ['XX'], ['hu', 'en-US'])).toBe('HU');
    expect(startCountry(DATA, [WHOLE_MAP], ['hu'])).toBe(WHOLE_MAP);
    expect(startCountry(DATA, [], ['en', 'de-AT'])).toBe('AT');
  });

  it('falls back to the whole map', () => {
    expect(startCountry(DATA, [undefined], ['en', 'en-US'])).toBe(WHOLE_MAP);
  });
});

describe('countryOptions', () => {
  it('sorts the countries by their name in the language', () => {
    expect(countryOptions(DATA, 'hu').map((c) => c.name)).toEqual([
      'Ausztria',
      'Magyarország',
      'Szlovákia',
    ]);
    expect(countryOptions(DATA, 'en').map((c) => c.code)).toEqual(['AT', 'HU', 'SK']);
  });
});

describe('formatNumber', () => {
  it('uses the decimal separator of the language and signs only the changes', () => {
    expect(formatNumber(14.25, 'hu', { digits: 1 })).toBe('14,3');
    expect(formatNumber(48, 'en', { signed: true })).toBe('+48');
  });
});

describe('bestAndWorst', () => {
  it('gives the first best and the first worst day', () => {
    expect(bestAndWorst([40, 70, 20, 70, 20])).toEqual([1, 2]);
  });

  it('gives nothing when every day is the same', () => {
    expect(bestAndWorst([50, 50])).toBeNull();
    expect(bestAndWorst([])).toBeNull();
  });
});

it('every record has a name, a unit and, where promised, a hint', () => {
  const texts = en.extremes;
  const records = GROUPS.flatMap((g) => g.records);
  expect(records.map((r) => r.id).sort()).toEqual(Object.keys(texts.names).sort());
  expect(
    records
      .filter((r) => r.hint)
      .map((r) => r.id)
      .sort(),
  ).toEqual(Object.keys(texts.hints).sort());
  for (const { unit } of records) expect(texts.units).toHaveProperty(unit);
  for (const { id } of GROUPS) expect(texts.groups).toHaveProperty(id);
});
