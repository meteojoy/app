import { parsePlaces, placeSearchRequest } from './photon';

describe('photon', () => {
  it('turns features into places with a detail line', () => {
    const places = parsePlaces({
      features: [
        {
          geometry: { coordinates: [20.008, 47.873] },
          properties: {
            osm_type: 'N',
            osm_id: 1,
            osm_key: 'natural',
            osm_value: 'peak',
            name: 'Kékes',
            city: 'Gyöngyös',
            county: 'Heves megye',
            country: 'Magyarország',
          },
        },
        // a név nélküli és a saját nevét ismétlő rész kimarad
        { geometry: { coordinates: [0, 0] }, properties: {} },
        {
          geometry: { coordinates: [19.04, 47.5] },
          properties: {
            osm_type: 'R',
            osm_id: 2,
            name: 'Budapest',
            city: 'Budapest',
            country: 'Magyarország',
          },
        },
      ],
    });
    expect(places).toEqual([
      {
        id: 'N1',
        name: 'Kékes',
        detail: 'Gyöngyös, Heves megye, Magyarország',
        lat: 47.873,
        lon: 20.008,
        kind: 'natural=peak',
      },
      { id: 'R2', name: 'Budapest', detail: 'Magyarország', lat: 47.5, lon: 19.04, kind: '=' },
    ]);
    expect(parsePlaces(null)).toEqual([]);
  });

  it('falls back to local names for languages Photon does not know', () => {
    const query = {
      text: 'kkees',
      near: { lat: 47.5, lon: 19 },
      bounds: [-25, 33, 45, 72],
    } as const;
    expect(placeSearchRequest({ ...query, lang: 'hu' }).params).toMatchObject({ lang: 'default' });
    expect(placeSearchRequest({ ...query, lang: 'en' }).params).toMatchObject({
      lang: 'en',
      bbox: '-25,33,45,72',
    });
  });
});
