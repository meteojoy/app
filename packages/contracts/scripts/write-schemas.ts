// A JSON Schema fájlok újragenerálása a Zod-sémákból: pnpm --filter @theweatheronmaps/contracts schemas
import { writeFileSync } from 'node:fs';
import { latestJsonSchema, manifestJsonSchema } from '../src/manifest.ts';

for (const [name, schema] of [
  ['manifest', manifestJsonSchema()],
  ['latest', latestJsonSchema()],
] as const) {
  writeFileSync(
    new URL(`../schemas/${name}.schema.json`, import.meta.url),
    JSON.stringify(schema, null, 2) + '\n',
  );
}
