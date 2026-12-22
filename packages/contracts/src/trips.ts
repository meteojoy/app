// Utazástervező (ADR-0007): a pipeline futásonként és tevékenységenként írja a reptéri napi
// indexeket (`{free|premium}/runs/{run}/trips/{activity}.json`); a manifest `trips` listája mutatja.
import { z } from 'zod';
import { RunId } from './manifest.ts';

export const TRIPS_SCHEMA_VERSION = 1;

/** IATA-reptérkód. */
export const Iata = z.string().regex(/^[A-Z]{3}$/);

export const AirportDays = z
  .object({
    index: z
      .array(z.int().min(0).max(100).nullable())
      .describe('Daily index of the area, one per day; null: no cell of the area has a value.'),
    best: z
      .array(z.tuple([z.number(), z.number()]).nullable())
      .describe('[lat, lon] of the best cell of the area, one per day.'),
  })
  .describe('Values per day, in the order of `days`.');
export type AirportDays = z.infer<typeof AirportDays>;

export const AirportIndex = z
  .object({
    schema_version: z.literal(TRIPS_SCHEMA_VERSION),
    run_id: RunId,
    activity: z.string().regex(/^[a-z][a-z0-9_]*$/),
    days: z.array(z.iso.date()).min(1).describe('UTC days of the values.'),
    airports: z
      .record(Iata, AirportDays)
      .describe('Airports with at least one value; a missing airport has no data.'),
  })
  .describe(
    "Daily activity index per airport, taken from the activity's area around the airport (a " +
      'percentile of the cells within a radius), not from the airport point itself.',
  );
export type AirportIndex = z.infer<typeof AirportIndex>;

export const airportIndexJsonSchema = () =>
  z.toJSONSchema(AirportIndex, { target: 'draft-2020-12', io: 'input' });
