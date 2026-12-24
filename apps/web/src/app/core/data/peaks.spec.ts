import { type PeakForecast, match, tileOf, tilesAround } from './peaks';

const peak = (lat: number, lon: number, elevation: number): PeakForecast => ({
  osm_id: 1,
  lat,
  lon,
  elevation,
  levels: { summit: elevation, mid: elevation, valley: elevation },
  values: [],
});

describe('peak tiles', () => {
  it('finds the same z12 tile as the pipeline', () => {
    // a pipeline `tile_ids`-ának eredménye ugyanezekre a pontokra
    expect(tileOf(47.8726, 20.00798, 12)).toEqual({ x: 2275, y: 1425 });
    expect(tileOf(45.8326, 6.8652, 12)).toEqual({ x: 2126, y: 1459 });
  });

  it('looks at the neighbouring tile only near a tile edge', () => {
    // a 2275/1425-ös csempe: é. sz. 47,872–47,931°, k. h. 19,951–20,039°
    expect(tilesAround(47.9, 20, 12)).toEqual([{ x: 2275, y: 1425 }]);
    expect(tilesAround(47.9, 20.038, 12)).toEqual([
      { x: 2275, y: 1425 },
      { x: 2276, y: 1425 },
    ]);
    // a Kékes 50 m-re van a csempe déli szélétől
    expect(tilesAround(47.8726, 20.00798, 12)).toEqual([
      { x: 2275, y: 1426 },
      { x: 2275, y: 1425 },
    ]);
  });
});

describe('match', () => {
  const kekes = peak(47.8726, 20.00798, 1014);
  const other = peak(47.8826, 20.00798, 900); // 1,1 km-re északra

  it('takes the nearest listed peak within 200 m', () => {
    expect(match([other, kekes], { lat: 47.873, lon: 20.008 })).toBe(kekes);
    expect(match([kekes], { lat: 47.8726 + 0.0027, lon: 20.00798 })).toBeNull(); // 300 m
  });

  it('checks the elevation of a clicked peak', () => {
    expect(match([kekes], { lat: 47.873, lon: 20.008, elevation: 1000 })).toBe(kekes);
    expect(match([kekes], { lat: 47.873, lon: 20.008, elevation: 980 })).toBeNull();
  });
});
