import type { Map as MapLibre } from 'maplibre-gl';
import { pointSubtitle } from '../point/point-panel';
import { PEAKS_LAYER, peakAt } from './peaks';

/** A MapLibre annyi része, amennyit a `peakAt` használ. */
function fakeMap(features: object[], hasLayer = true) {
  const queries: unknown[] = [];
  const map = {
    getLayer: (id: string) => (hasLayer && id === PEAKS_LAYER ? {} : undefined),
    queryRenderedFeatures: (box: unknown, options: unknown) => {
      queries.push({ box, options });
      return features;
    },
  };
  return { map: map as unknown as MapLibre, queries };
}

const kekes = {
  geometry: { type: 'Point', coordinates: [20.0089, 47.8726] },
  properties: { name: 'Kékes', 'name:en': 'Kekes', ele: 1014.4, rank: 1 },
};

describe('peakAt', () => {
  it('returns the peak around the tap in the page language, with its elevation', () => {
    const { map, queries } = fakeMap([kekes]);
    expect(peakAt(map, 100, 200, 'en')).toEqual({
      lat: 47.8726,
      lon: 20.0089,
      name: 'Kekes',
      elevation: 1014,
    });
    expect(queries).toEqual([
      {
        box: [
          [88, 188],
          [112, 212],
        ],
        options: { layers: [PEAKS_LAYER] },
      },
    ]);
  });

  it('falls back to the local name and leaves out a missing elevation', () => {
    const { map } = fakeMap([{ ...kekes, properties: { name: 'Kékes' } }]);
    expect(peakAt(map, 0, 0, 'hu')).toEqual({ lat: 47.8726, lon: 20.0089, name: 'Kékes' });
  });

  it('finds nothing without a peak nearby or without the layer', () => {
    expect(peakAt(fakeMap([]).map, 0, 0, 'hu')).toBeUndefined();
    expect(peakAt(fakeMap([kekes], false).map, 0, 0, 'hu')).toBeUndefined();
  });
});

describe('pointSubtitle', () => {
  it('shows the elevation of a peak instead of the coordinates', () => {
    expect(pointSubtitle({ lat: 47.873, lon: 20.009, elevation: 1014 }, 'en')).toBe('1,014 m');
    expect(pointSubtitle({ lat: 47.873, lon: 20.009 }, 'hu')).toBe('47.87, 20.01');
  });
});
