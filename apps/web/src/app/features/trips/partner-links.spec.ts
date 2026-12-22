import { describe, expect, it } from 'vitest';
import { flightsUrl, staysUrl } from './partner-links';

describe('partner links', () => {
  it('opens the Skyscanner day view of the round trip', () => {
    expect(flightsUrl('BUD', 'AGP', '2026-12-24', '2026-12-27')).toBe(
      'https://www.skyscanner.net/transport/flights/bud/agp/261224/261227/?rtn=1',
    );
  });

  it('searches stays in the destination city for the nights of the trip', () => {
    const url = new URL(staysUrl('Málaga', '2026-12-24', '2026-12-27', 'hu'));
    expect(url.origin + url.pathname).toBe('https://www.booking.com/searchresults.html');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      ss: 'Málaga',
      checkin: '2026-12-24',
      checkout: '2026-12-27',
      group_adults: '2',
      lang: 'hu',
    });
  });
});
