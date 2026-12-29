import type { AreaExtremes, ExtremeId, Extremes } from '@meteojoy/contracts';

/** Az ország helyén: az egész térkép. */
export const WHOLE_MAP = 'all';

type Unit = 'days' | 'index' | 'points' | 'celsius' | 'mm' | 'hours' | 'kmh';

export interface RecordStyle {
  id: ExtremeId;
  unit: Unit;
  digits?: number;
  /** Változás: a növekedés is előjelet kap. */
  signed?: boolean;
  /** Van egysoros magyarázata (`extremes.hints`). */
  hint?: boolean;
}

/** A legek a panel sorrendjében, csoportonként. */
export const GROUPS: readonly { id: string; records: readonly RecordStyle[] }[] = [
  {
    id: 'index',
    records: [
      { id: 'good_days', unit: 'days', hint: true },
      { id: 'bad_days', unit: 'days', hint: true },
      { id: 'best_day', unit: 'index', hint: true },
      { id: 'index_turn', unit: 'points', signed: true, hint: true },
    ],
  },
  {
    id: 'temperature',
    records: [
      { id: 'warmest', unit: 'celsius', digits: 1 },
      { id: 'coldest', unit: 'celsius', digits: 1 },
      { id: 'daily_range', unit: 'celsius', digits: 1, hint: true },
      { id: 'temperature_turn', unit: 'celsius', digits: 1, signed: true, hint: true },
      { id: 'wind_chill', unit: 'celsius', digits: 1, hint: true },
    ],
  },
  {
    id: 'rain',
    records: [
      { id: 'precipitation', unit: 'mm', digits: 1, hint: true },
      { id: 'wettest_day', unit: 'mm', digits: 1, hint: true },
    ],
  },
  {
    id: 'sky',
    records: [
      { id: 'sunniest', unit: 'hours', digits: 1, hint: true },
      { id: 'gloomiest', unit: 'hours', digits: 1, hint: true },
      { id: 'gust', unit: 'kmh' },
    ],
  },
];

/** A szám a nyelv szerint; a mértékegység a fordításból jön. */
export function formatNumber(value: number, lang: string, style: Partial<RecordStyle>): string {
  return new Intl.NumberFormat(lang, {
    minimumFractionDigits: style.digits ?? 0,
    maximumFractionDigits: style.digits ?? 0,
    signDisplay: style.signed ? 'exceptZero' : 'auto',
  }).format(value);
}

export const areaOf = (data: Extremes, country: string): AreaExtremes | undefined =>
  country === WHOLE_MAP ? data.all : data.countries[country];

/**
 * A nyíló panel országa: az első, amelyről van adat, a kért (URL, korábbi választás), majd a
 * felület és a böngésző nyelvéből következő ország; különben az egész térkép.
 */
export function startCountry(
  data: Extremes,
  wanted: readonly (string | undefined)[],
  langs: readonly string[],
): string {
  const regions = langs.map((lang) => new Intl.Locale(lang).maximize().region);
  const known = (c: string | undefined): c is string => !!c && !!areaOf(data, c);
  return [...wanted, ...regions].find(known) ?? WHOLE_MAP;
}

/** Az országok a nevükkel, a nyelv ábécéje szerint. */
export function countryOptions(data: Extremes, lang: string): { code: string; name: string }[] {
  const names = new Intl.DisplayNames(lang, { type: 'region' });
  const collator = new Intl.Collator(lang);
  return Object.keys(data.countries)
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

/** A legjobb és a leggyengébb nap sorszáma; `null`, ha a napok egyformák. */
export function bestAndWorst(index: readonly number[]): [number, number] | null {
  const best = Math.max(...index);
  const worst = Math.min(...index);
  return best > worst ? [index.indexOf(best), index.indexOf(worst)] : null;
}
