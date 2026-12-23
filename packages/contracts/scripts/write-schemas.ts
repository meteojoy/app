// A JSON Schema fájlok újragenerálása a Zod-sémákból: pnpm --filter @meteojoy/contracts schemas
import { writeFileSync } from 'node:fs';
import { latestJsonSchema, manifestJsonSchema, peakTileJsonSchema } from '../src/manifest.ts';
import { airportIndexJsonSchema, routeNetworkJsonSchema } from '../src/trips.ts';

for (const [name, schema] of [
  ['manifest', manifestJsonSchema()],
  ['latest', latestJsonSchema()],
  ['peak-tile', peakTileJsonSchema()],
  ['trips', airportIndexJsonSchema()],
  ['routes', routeNetworkJsonSchema()],
] as const) {
  writeFileSync(
    new URL(`../schemas/${name}.schema.json`, import.meta.url),
    JSON.stringify(schema, null, 2) + '\n',
  );
}
