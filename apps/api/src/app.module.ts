import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { DbModule } from './db/db.module.js';
import { HealthModule } from './health/health.module.js';
import { PlacesModule } from './places/places.module.js';

@Module({
  imports: [DbModule, HealthModule, PlacesModule],
  providers: [{ provide: APP_PIPE, useValue: new StandardSchemaValidationPipe() }],
})
export class AppModule {}
