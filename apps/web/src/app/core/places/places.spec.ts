import { nearestPlaceRequest, parsePlaces, placeSearchRequest } from './places';

describe('places', () => {
  it('asks the API near the map centre in the app language', () => {
    const query = { text: 'kkees', near: { lat: 47.4979, lon: 19.0402 } };
    expect(placeSearchRequest('/api/', { ...query, lang: 'hu' })).toEqual({
      url: '/api/places/search',
      params: { q: 'kkees', lat: '47.50', lon: '19.04', lang: 'hu' },
    });
    expect(placeSearchRequest('/api/', { ...query, lang: 'de' }).params).toMatchObject({
      lang: 'en',
    });
  });

  it('asks the name of a point precisely enough to find a summit', () => {
    expect(nearestPlaceRequest('/api/', { lat: 47.4979, lon: 19.0402 }, 'hu')).toEqual({
      url: '/api/places/nearest',
      params: { lat: '47.498', lon: '19.040', lang: 'hu' },
    });
  });

  it('reads the places of the response', () => {
    const kekes = {
      id: 'N26863355',
      name: 'Kékes',
      detail: 'Heves, Magyarország',
      lat: 47.8726,
      lon: 20.00798,
      kind: 'natural=peak',
    };
    expect(parsePlaces({ places: [kekes] })).toEqual([kekes]);
    expect(parsePlaces(null)).toEqual([]);
  });
});
