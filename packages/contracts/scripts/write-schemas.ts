// A JSON Schema fájlok újragenerálása a Zod-sémákból: pnpm --filter @meteojoy/contracts schemas
import { writeFileSync } from 'node:fs';
import { extremesJsonSchema } from '../src/extremes.ts';
import {
  historyJsonSchema,
  latestJsonSchema,
  manifestJsonSchema,
  peakTileJsonSchema,
} from '../src/manifest.ts';
import {
  airportIndexJsonSchema,
  mountainIndexJsonSchema,
  mountainMonthsJsonSchema,
  routeNetworkJsonSchema,
} from '../src/trips.ts';

for (const [name, schema] of [
  ['manifest', manifestJsonSchema()],
  ['latest', latestJsonSchema()],
  ['peak-tile', peakTileJsonSchema()],
  ['history', historyJsonSchema()],
  ['trips', airportIndexJsonSchema()],
  ['routes', routeNetworkJsonSchema()],
  ['mountains', mountainIndexJsonSchema()],
  ['mountain-months', mountainMonthsJsonSchema()],
  ['extremes', extremesJsonSchema()],
] as const) {
  writeFileSync(
    new URL(`../schemas/${name}.schema.json`, import.meta.url),
    JSON.stringify(schema, null, 2) + '\n',
  );
}
