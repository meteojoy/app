import type { LayerSpecification, Map as MapLibre } from 'maplibre-gl';
import { addWaterAbove, localizeLabels, topLabels } from './basemap';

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

describe('localizeLabels', () => {
  it('writes names in the language of the page and leaves road numbers and icons alone', () => {
    const changed = new Map<string, unknown>();
    const map = {
      setLayoutProperty: (id: string, _: string, value: unknown) => changed.set(id, value),
    };
    const label = (id: string, textField?: unknown) =>
      ({ id, type: 'symbol', layout: { 'text-field': textField } }) as LayerSpecification;
    const layers = [
      layer('water', 'fill'),
      label('road_oneway'),
      label('highway-shield', ['to-string', ['get', 'ref']]),
      label('label_city', ['coalesce', ['get', 'name_en'], ['get', 'name']]),
    ];

    localizeLabels(map as unknown as MapLibre, layers, 'hu');

    expect([...changed.keys()]).toEqual(['label_city']);
    expect(changed.get('label_city')).toEqual([
      'coalesce',
      ['get', 'name:hu'],
      ['get', 'name:latin'],
      ['get', 'name'],
    ]);
  });

  it('rewrites its own names when the language changes', () => {
    let textField: unknown = ['get', 'name_en'];
    const map = {
      setLayoutProperty: (_: string, __: string, value: unknown) => (textField = value),
    };
    for (const lang of ['hu', 'en']) {
      const city = { id: 'city', type: 'symbol', layout: { 'text-field': textField } };
      localizeLabels(map as unknown as MapLibre, [city as LayerSpecification], lang);
      expect(textField).toContainEqual(['get', `name:${lang}`]);
    }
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
