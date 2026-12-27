import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { PlacesImporter } from './places/places-importer.js';

// A helylista betöltése (évente). A pipeline helyben készíti (`uv run pipeline places`), aztán:
//   scp out/free/places/places.csv.gz deploy@<szerver>:places.csv.gz
//   cd /opt/meteojoy && docker compose run --rm -T \
//     -v /home/deploy/places.csv.gz:/data/places.csv.gz:ro api-prod node dist/import-places.js /data/places.csv.gz
// (a stagingre ugyanez `api-staging`-gel). Fájl helyett URL is megadható.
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
