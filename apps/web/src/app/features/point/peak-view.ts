import type { Manifest, PeakLevel } from '@meteojoy/contracts';
import type { PeakSeries } from '../../core/data/peaks';
import { localDay, localDayBounds } from '../../core/time/local-day';
import { type IndexLayer, frameDay } from '../map/frames';

type Series = (number | null)[];

export interface PeakLevelView {
  level: PeakLevel;
  /** m */
  elevation: number;
  t: Series;
  /** Hőérzet: hidegben szélhűtés, melegben UTCI árnyékban. */
  feelsLike: Series;
  wind: Series;
  /** Ahonnan fúj, fok. */
  windDir: Series;
  /** Lökés; csak a csúcson van, a többi szinten csupa `null`. */
  gust: Series;
  /** A csapadék hó-hányada, %. */
  snow: Series;
  /** 1: a szint felhőben van, 0: nincs; május–szeptemberben csupa `null`. */
  cloud: Series;
  /** A kocka tevékenységének órás indexe; csak a csúcson, és ha a tevékenységnek van ilyen. */
  index: Series;
}

/** A csúcs-előrejelzés a kocka helyi napjára: a táblázat oszlopai a nap lépései. */
export interface PeakView {
  times: Date[];
  /** A buborék oszlopa: órás nézetben a kocka ideje, napi nézetben a helyi dél (legközelebbi lépés). */
  current: number;
  /** Csúcs, közép, völgy; az alacsonyabb csak akkor, ha a fölötte lévőnél lejjebb van (ahol a
   * modell felszíne a csúcs fölött van, a három szint egybeesik: ott csak a csúcs). */
  levels: PeakLevelView[];
  freezingLevel: Series;
  precip: Series;
  /** m; `null`, ha a profilban nincs felhő, május–szeptemberben mindig. */
  cloudBase: Series;
  /** Mértékegység változónként, a manifestből. */
  units: Readonly<Record<string, string>>;
}

const LEVELS: readonly PeakLevel[] = ['summit', 'mid', 'valley'];
const NOON_MS = 12 * 3_600_000;

/** `null`: a csomagban nincs lépés a kocka napján (Premium-nap), vagy a manifestben nincs csúcs. */
export function peakView(
  manifest: Manifest,
  { pack, peak }: PeakSeries,
  frame: IndexLayer,
  timeZone?: string,
): PeakView | null {
  const fields = manifest.peaks?.fields ?? [];
  const day = frameDay(frame, timeZone);
  const columns = pack.steps.flatMap((s, k) =>
    localDay(Date.parse(s), timeZone) === day ? [k] : [],
  );
  if (!fields.length || !columns.length) return null;

  const column = (i: number): Series => columns.map((k) => peak.values[i]?.[k] ?? null);
  const series = (variable: string, level?: PeakLevel): Series =>
    column(fields.findIndex((f) => f.variable === variable && f.level === level));
  const index = (level: PeakLevel): Series =>
    column(
      fields.findIndex(
        (f) => f.kind === 'index' && f.activity === frame.activity && f.level === level,
      ),
    );
  const times = columns.map((k) => new Date(pack.steps[k]!));
  const at =
    frame.time.type === 'hour'
      ? Date.parse(frame.time.valid)
      : localDayBounds(day, timeZone)[0] + NOON_MS;
  const gaps = times.map((time) => Math.abs(time.getTime() - at));
  return {
    times,
    current: gaps.indexOf(Math.min(...gaps)),
    levels: LEVELS.map((level) => ({
      level,
      elevation: peak.levels[level],
      t: series('t', level),
      feelsLike: series('feels_like', level),
      wind: series('wind', level),
      windDir: series('wind_dir', level),
      gust: series('gust', level),
      snow: series('snow', level),
      cloud: series('cloud', level),
      index: index(level),
    })).filter((level, i, all) => i === 0 || level.elevation < all[i - 1]!.elevation),
    freezingLevel: series('freezing_level'),
    precip: series('precip'),
    cloudBase: series('cloud_base'),
    units: Object.fromEntries(fields.map((f) => [f.variable ?? f.id, f.unit])),
  };
}

/** Nyolc égtáj (a fordítási kulcsok): az irány, ahonnan a szél fúj. */
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export const compass = (degrees: number): (typeof COMPASS)[number] =>
  COMPASS[Math.round(degrees / 45) % 8]!;

/** Szám a nyelv formájában, kerekítve; „-0” nélkül (a −0,4 °C nulla fok). */
export const formatValue = (value: number | null, lang: string, digits = 0): string =>
  value === null
    ? '–'
    : (Number(value.toFixed(digits)) || 0).toLocaleString(lang, {
        maximumFractionDigits: digits,
      });
