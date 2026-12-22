import type { LayerSpecification } from 'maplibre-gl';
import { topLabels } from './basemap';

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
