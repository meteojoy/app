import { Module } from '@nestjs/common';
import { PlacesController } from './places.controller.js';
import { PlacesImporter } from './places-importer.js';
import { PlacesService } from './places.service.js';

@Module({
  controllers: [PlacesController],
  providers: [PlacesService, PlacesImporter],
  exports: [PlacesImporter],
})
export class PlacesModule {}
