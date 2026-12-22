import type { LayerSpecification, Map as MapLibre } from 'maplibre-gl';
import { addWaterAbove, topLabels } from './basemap';

const layer = (id: string, type: string) => ({ id, type }) as LayerSpecification;

describe('topLabels', () => {
  it('skips labels sitting between roads and keeps only the trailing label block', () => {
    // az OpenFreeMap `dark` stílusának sorrendje röviden
    const layers = [
      layer('water', 'fill'),
      layer('water_name', 'symbol'),
      layer('highway_motorway_inner', 'line'),
      layer('highway_name_other', 'symbol'),
      layer('boundary_country', 'line'),
      layer('place_town', 'symbol'),
      layer('place_city', 'symbol'),
    ];
    expect(topLabels(layers).map((l) => l.id)).toEqual(['place_town', 'place_city']);
  });

  it('is empty when the style ends without labels', () => {
    expect(topLabels([layer('water', 'fill')])).toEqual([]);
    expect(topLabels([])).toEqual([]);
  });
});

describe('addWaterAbove', () => {
  it('copies the water fills above the index, under the labels, and returns the lowest copy', () => {
    const added: [string, string | undefined][] = [];
    const map = {
      addLayer: (l: { id: string }, before?: string) => added.push([l.id, before]),
    };
    const layers = [
      layer('background', 'background'),
      { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water' },
      { id: 'park', type: 'fill', source: 'openmaptiles', 'source-layer': 'park' },
      { id: 'waterway', type: 'line', source: 'openmaptiles', 'source-layer': 'waterway' },
      layer('place_city', 'symbol'),
    ] as LayerSpecification[];

    expect(addWaterAbove(map as unknown as MapLibre, layers, 'place_city')).toBe('mj-water');
    expect(added).toEqual([['mj-water', 'place_city']]);
  });

  it('leaves a style without water untouched', () => {
    const map = { addLayer: () => expect.unreachable() };
    expect(addWaterAbove(map as unknown as MapLibre, [layer('bg', 'background')], undefined)).toBe(
      undefined,
    );
  });
});
