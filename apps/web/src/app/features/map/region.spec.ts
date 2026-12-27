import { type Bounds, DETAIL_SHARE, contains, tileClip, viewShare } from './region';

const ALPS: Bounds = [5, 43.4, 16.6, 48.6];

describe('viewShare', () => {
  it('is 1 inside the region and 0 beside it', () => {
    expect(viewShare([10, 46, 12, 47], ALPS)).toBe(1);
    expect(viewShare([17, 46, 23, 48.5], ALPS)).toBe(0);
    expect(viewShare([10, 50, 12, 52], ALPS)).toBe(0);
  });

  it('offers the region once half of the view is in it', () => {
    // fél nézet a régió keleti szélén túl
    expect(viewShare([15.6, 46, 17.6, 47], ALPS)).toBeCloseTo(0.5);
    // a kezdőnézet (z4, középen az Alpokkal) még nem: a régió a nézet kis része
    expect(viewShare([-13, 37, 43, 57], ALPS)).toBeLessThan(DETAIL_SHARE);
    // telefon, z6, Innsbruck
    expect(viewShare([9.2, 44.2, 13.5, 50], ALPS)).toBeGreaterThan(DETAIL_SHARE);
  });
});

it('contains the points of the region only', () => {
  expect(contains(ALPS, { lat: 47.27, lon: 11.39 })).toBe(true);
  expect(contains(ALPS, { lat: 47.5, lon: 19.05 })).toBe(false);
});

it('gives the rectangle in tile coordinates', () => {
  // a z1-es bal felső csempe: a Greenwich és az Egyenlítő a jobb alsó sarka
  expect(tileClip([-90, 0, 0, 66.51326], 1 - 1, 0, 1)).toEqual([
    expect.closeTo(0.5),
    expect.closeTo(0.5, 4),
    expect.closeTo(1),
    expect.closeTo(1),
  ]);
  // a szomszéd csempében ugyanaz a téglalap egy egységgel balra van
  expect(tileClip([-90, 0, 0, 66.51326], 1, 0, 1)[0]).toBeCloseTo(-0.5);
});
