// „Legek” országonként: az ingyenes napok szélső értékei a települések között. A pipeline futásonként
// és tevékenységenként írja (`free/runs/{run}/extremes/{activity}.json`); a manifest `extremes`
// listája mutatja.
import { z } from 'zod';
import { LocalizedText, RunId } from './manifest.ts';

export const EXTREMES_SCHEMA_VERSION = 1;

export const ExtremeId = z
  .enum([
    'good_days',
    'bad_days',
    'best_day',
    'index_turn',
    'warmest',
    'coldest',
    'daily_range',
    'temperature_turn',
    'wind_chill',
    'precipitation',
    'wettest_day',
    'sunniest',
    'gloomiest',
    'gust',
  ])
  .describe(
    'good_days, bad_days: number of days with an index of at least 60, or below 40. ' +
      'best_day: highest daily index. index_turn: largest change of the daily index from one day ' +
      'to the next, signed. warmest, coldest: highest and lowest temperature, °C. daily_range: ' +
      'largest difference between the highest and lowest temperature of a day, °C. ' +
      'temperature_turn: largest change of the daily maximum from one day to the next, °C, ' +
      'signed. wind_chill: how far the wind chill is below the air temperature, °C, counted up to ' +
      '10 °C of air temperature. precipitation, wettest_day: total of the period and of one day, mm. sunniest, gloomiest: most and least ' +
      'sunshine in the period, hours. gust: strongest gust, km/h.',
  );
export type ExtremeId = z.infer<typeof ExtremeId>;

export const ExtremePlace = z.object({
  name: LocalizedText,
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .describe('ISO 3166-1 alpha-2, and XK for Kosovo.'),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  value: z.number(),
  day: z.iso
    .date()
    .optional()
    .describe('UTC day of the value; missing when the value belongs to the whole period.'),
  index: z
    .array(z.int().min(0).max(100))
    .optional()
    .describe('Daily index of the place, only for good_days and bad_days.'),
});
export type ExtremePlace = z.infer<typeof ExtremePlace>;

export const AreaExtremes = z
  .object({
    index: z
      .array(z.int().min(0).max(100))
      .describe('Median daily index of the settlements of the area.'),
    contrast: z
      .object({ time: z.iso.datetime(), warm: ExtremePlace, cold: ExtremePlace })
      .describe('The largest temperature difference (°C) within the area in the same hour.'),
    records: z
      .partialRecord(ExtremeId, z.array(ExtremePlace).min(1).max(3))
      .describe(
        'At most three places each, the most extreme first, at least 30 km apart. A record that ' +
          'no place reaches (no good day, no rain) is missing.',
      ),
  })
  .describe('Values per day are in the order of `days`.');
export type AreaExtremes = z.infer<typeof AreaExtremes>;

export const Extremes = z
  .object({
    schema_version: z.literal(EXTREMES_SCHEMA_VERSION),
    run_id: RunId,
    activity: z.string().regex(/^[a-z][a-z0-9_]*$/),
    days: z.array(z.iso.date()).min(1).describe('UTC days the values are taken from.'),
    all: AreaExtremes.describe('The whole map.'),
    countries: z
      .record(z.string().regex(/^[A-Z]{2}$/), AreaExtremes)
      .describe('By country; one with only a few settlements on the map is missing.'),
  })
  .describe(
    'Extremes of the forecast among the larger settlements of each country, at most 500 per ' +
      'country. Forecast values of the map grid, not measurements.',
  );
export type Extremes = z.infer<typeof Extremes>;

export const extremesJsonSchema = () =>
  z.toJSONSchema(Extremes, { target: 'draft-2020-12', io: 'input' });
