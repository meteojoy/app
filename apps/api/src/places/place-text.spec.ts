import { type PlaceRow, presentPlace, searchText, typoVariants } from './place-text.js';

const row = (overrides: Partial<PlaceRow> = {}): PlaceRow => ({
  id: 'N1',
  kind: 'place=city',
  name: 'Wien',
  name_en: 'Vienna',
  name_hu: 'Bécs',
  lat: 48.2,
  lon: 16.37,
  country: 'AT',
  region: 'Wien',
  region_en: 'Vienna',
  region_hu: 'Bécs',
  ...overrides,
});

describe('typoVariants', () => {
  it('adds every adjacent swap once', () => {
    expect(typoVariants('kkees')).toEqual(['kkees', 'kekes', 'kkese']);
    expect(typoVariants('abc')).toEqual(['abc', 'bac', 'acb']);
  });

  it('swaps code points, not UTF-16 halves', () => {
    expect(typoVariants('a𝔸b')).toEqual(['a𝔸b', '𝔸ab', 'ab𝔸']);
  });
});

describe('searchText', () => {
  it('runs the typo channel for single words of four letters or more', () => {
    expect(searchText('kek')).toMatchObject({ singleWord: true, words: [], variants: [] });
    expect(searchText('kkees')).toMatchObject({
      variants: ['kkees', 'kekes', 'kkese'],
      maxDistance: 1,
    });
    expect(searchText('balatno').maxDistance).toBe(2);
  });

  it('keeps the long words of a multi-word query and notes a short last word', () => {
    expect(searchText('kekes teto')).toMatchObject({
      singleWord: false,
      words: ['kekes', 'teto'],
      partialLastWord: false,
      variants: [],
    });
    expect(searchText('lake of constance')).toMatchObject({ words: ['lake', 'constance'] });
    expect(searchText('mont bl')).toMatchObject({ words: ['mont'], partialLastWord: true });
    expect(searchText('a b')).toMatchObject({ words: [], partialLastWord: false });
  });
});

describe('presentPlace', () => {
  it('uses the names of the language and drops a region equal to the name', () => {
    expect(presentPlace(row(), 'hu')).toEqual({
      id: 'N1',
      name: 'Bécs',
      detail: 'Ausztria',
      lat: 48.2,
      lon: 16.37,
      kind: 'place=city',
    });
    expect(presentPlace(row(), 'en')).toMatchObject({ name: 'Vienna', detail: 'Austria' });
  });

  it('falls back to the local name, and to English for non-Latin local names in Hungarian', () => {
    const kekes = row({
      name: 'Kékes',
      name_en: '',
      name_hu: '',
      country: 'HU',
      region: 'Heves',
      region_en: 'Heves',
      region_hu: 'Heves',
    });
    expect(presentPlace(kekes, 'en')).toMatchObject({ name: 'Kékes', detail: 'Heves, Hungary' });
    expect(presentPlace(kekes, 'hu')).toMatchObject({
      name: 'Kékes',
      detail: 'Heves, Magyarország',
    });
    const moscow = row({ name: 'Москва', name_en: 'Moscow', name_hu: '', country: 'RU' });
    expect(presentPlace(moscow, 'hu').name).toBe('Moscow');
    expect(presentPlace({ ...moscow, name_hu: 'Moszkva' }, 'hu').name).toBe('Moszkva');
  });

  it('names every country of a place on the border', () => {
    const peak = row({
      name: 'Geschriebenstein / Írott-kő',
      name_hu: 'Írott-kő',
      country: 'AT HU',
      region: '',
      region_en: '',
      region_hu: '',
    });
    expect(presentPlace(peak, 'hu').detail).toBe('Ausztria / Magyarország');
    expect(presentPlace(peak, 'en').detail).toBe('Austria / Hungary');
  });

  it('leaves out an unknown country and an empty region', () => {
    expect(
      presentPlace(row({ country: '', region: '', region_en: '', region_hu: '' }), 'en').detail,
    ).toBe('');
  });
});
