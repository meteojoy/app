import { Controller, Get, Header, Query } from '@nestjs/common';
import { PlaceSearchQuery, type PlaceSearchResponse } from '@meteojoy/contracts';
import { PlacesService } from './places.service.js';

@Controller('places')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  /** Helykereső: települések, tájak, csúcsok; elgépelés-tűrő, a térkép közepe felé súlyoz. */
  @Get('search')
  @Header('Cache-Control', 'public, max-age=3600')
  // nyilvános adat süti nélkül: bármely eredetről hívható (a web a meteojoy.com-ról, az API az api.-ról)
  @Header('Access-Control-Allow-Origin', '*')
  async search(
    @Query({ schema: PlaceSearchQuery }) query: PlaceSearchQuery,
  ): Promise<PlaceSearchResponse> {
    return { places: await this.places.search(query) };
  }
}
