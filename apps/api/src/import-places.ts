import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { PlacesImporter } from './places/places-importer.js';

// A helylista betöltése (évente, a pipeline Places workflow-ja után), a szerveren:
//   docker compose run --rm api-prod node dist/import-places.js https://data.meteojoy.com/free/places/places.csv.gz
// Ha a helyek száma 20%-nál többel csökkenne, nem cserél; szándékos csökkenésnél: --force.
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { force: { type: 'boolean', default: false } },
});
const [source] = positionals;
if (!source) {
  console.error('Usage: import-places <url or file of places.csv.gz> [--force]');
  process.exit(2);
}

const app = await NestFactory.createApplicationContext(AppModule);
try {
  await app.get(PlacesImporter).run(source, { force: values.force });
} finally {
  await app.close();
}
