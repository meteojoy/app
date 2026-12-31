import type { PointSeries } from '../../core/data/points';
import { localDay } from '../../core/time/local-day';
import { type IndexLayer, frameDay } from '../map/frames';
import { thunderChance } from './point-view';
import { solarElevation } from './sun';

/** Felhőfajták: a tíz fő nemzetségből annyi, amennyi a modell három szintjéből kiolvasható. */
export type CloudKind =
  | 'cirrus'
  | 'cirrostratus'
  | 'altocumulus'
  | 'altostratus'
  | 'cumulus'
  | 'stratocumulus'
  | 'stratus'
  | 'nimbostratus'
  | 'cumulonimbus';

export type Precipitation = 'rain' | 'shower' | 'sleet' | 'snow' | 'snowShower' | 'ice';

/** Az ég képe egy időpontban, vagy napi nézetben a nap világos óráiban. */
export interface Sky {
  /** Az ég hány nyolcada felhős (0–8). */
  oktas: number;
  /** A földről látható felhők, elöl a legtöbb eget takaró; üres, ha a futásban nincsenek szintek. */
  clouds: CloudKind[];
  precipitation: Precipitation | null;
  thunder: boolean;
  night: boolean;
  /** A levegő hőmérséklete, °C; napi nézetben a világos órák legmagasabbja. */
  temperature: number;
  daily: boolean;
}

/** A csúcs-előrejelzés értékei, ha a buborék a csúcsot értékeli. */
export interface SummitWeather {
  at: Date;
  t: number | null;
  /** mm/h */
  precip: number | null;
  /** A csapadék hó-hányada, %. */
  snow: number | null;
}

export interface Conditions {
  /** Felhőzet összesen és szintenként, %; a szint `null`, ha a futásban nincs. */
  cloud: number;
  low: number | null;
  mid: number | null;
  high: number | null;
  /** J/kg */
  cape: number;
  wet: boolean;
  /** A csapadék hó-hányada, 0–1. */
  snow: number;
  ice: boolean;
  /** A zivatar esélye, %. */
  thunder: number;
}

const HOUR = 3_600_000;
const OKTA = 12.5;
const WET_RATE = 0.1; // mm/h: ennyitől esik
const WET_DAY = 0.5; // mm a világos órákban: ennyitől esős a nap
const ICE = 0.1; // mm a modell lépésében
const THUNDER = 30; // %: ettől a zivatar már a kép része, nem csak egy lehetőség
const CONVECTIVE = 50; // J/kg: ettől a tagolt alacsony felhő gomoly, nem gomolyos réteg
const SEEN = 10; // %: ennyi eget takaró felhő már említésre méltó
const SHEET = 6 * OKTA; // %: ettől összefüggő lepel, alatta foltok

/**
 * Az ég a pontban a kockára. Csúcson (`summit`) a csúcs időpontjára, a csúcs hőmérsékletével;
 * napi nézetben a világos órákból. `null`: a csomagban nincs adat a kockára.
 */
export function skyAt(
  series: PointSeries,
  frame: IndexLayer,
  point: { lat: number; lon: number },
  summit: SummitWeather | null,
  timeZone?: string,
): Sky | null {
  const steps = series.pack.steps.map((s) => Date.parse(s));
  const light = (at: number) => solarElevation(new Date(at), point.lat, point.lon) > 0;
  const moment =
    summit?.at.getTime() ?? (frame.time.type === 'hour' ? Date.parse(frame.time.valid) : null);
  let hours: number[];
  if (moment !== null) {
    hours = [steps.indexOf(moment)].filter((k) => k >= 0);
  } else {
    const day = frameDay(frame, timeZone);
    const all = steps.flatMap((step, k) => (localDay(step, timeZone) === day ? [k] : []));
    hours = all.filter((k) => light(steps[k]!));
    if (!hours.length) hours = all; // sarki éjszaka
  }

  const values = (id: string) =>
    hours.map((k) => series.values.get(id)?.[k] ?? null).filter((v) => v !== null);
  const highest = (id: string) => Math.max(0, ...values(id));
  // a ritkább lépés többet számít: egy érték az előző lépés óta eltelt időé
  const length = (k: number) => (k ? (steps[k]! - steps[k - 1]!) / HOUR : 1);
  const mean = (id: string): number | null => {
    let [sum, total] = [0, 0];
    for (const k of hours) {
      const value = series.values.get(id)?.[k];
      if (value == null) continue;
      sum += value * length(k);
      total += length(k);
    }
    return total ? sum / total : null;
  };

  const cloud = mean('cloud');
  const t = values('t2m');
  if (cloud === null || !t.length) return null;
  const rain = hours.reduce(
    (sum, k) => sum + (series.values.get('precip')?.[k] ?? 0) * length(k),
    0,
  );
  const temperature = summit?.t ?? Math.max(...t);
  return {
    ...describe({
      cloud,
      low: mean('cloud_low'),
      mid: mean('cloud_mid'),
      high: mean('cloud_high'),
      cape: highest('cape'),
      wet: moment === null ? rain >= WET_DAY : (summit?.precip ?? highest('precip')) >= WET_RATE,
      snow: summit?.snow != null ? summit.snow / 100 : snowShare(mean('t2m')!, mean('td2m')),
      ice: highest('freezing_rain') >= ICE,
      // órás nézetben a lépés esélye, napiban a világos óráké együtt
      thunder:
        moment === null
          ? (thunderChance(series, frame, point, timeZone)?.value ?? 0)
          : highest('thunder'),
    }),
    night: moment !== null && !light(moment),
    temperature,
    daily: moment === null,
  };
}

/** Az ég képe a mért mennyiségekből. A felhőfajta becslés: a modell csak a szintek takarását adja. */
export function describe(
  c: Conditions,
): Pick<Sky, 'oktas' | 'clouds' | 'precipitation' | 'thunder'> {
  const thunder = c.thunder >= THUNDER;
  // derült égből nem esik: egy rövid zápor felhője a napi átlagban elveszne
  const oktas = Math.max(Math.round(c.cloud / OKTA), c.wet || thunder ? 1 : 0);
  const broken = oktas < 7;
  let precipitation: Precipitation | null = null;
  if (c.ice) precipitation = 'ice';
  else if (c.wet && c.snow > 0.75) precipitation = broken ? 'snowShower' : 'snow';
  else if (c.wet && c.snow > 0.25) precipitation = 'sleet';
  else if (c.wet) precipitation = broken ? 'shower' : 'rain';
  return { oktas, clouds: cloudKinds(c, thunder, broken), precipitation, thunder };
}

function cloudKinds(c: Conditions, thunder: boolean, broken: boolean): CloudKind[] {
  if (thunder) return ['cumulonimbus'];
  const { low, mid, high } = c;
  if (low === null || mid === null || high === null) return [];
  if (c.wet && !broken) return ['nimbostratus'];
  const convective = c.cape >= CONVECTIVE && low < SHEET;
  // a földről nézve a felsőbb szintből csak az látszik, amit az alsóbbak szabadon hagynak
  const layers: [CloudKind, number][] = [
    [convective ? 'cumulus' : low < SHEET ? 'stratocumulus' : 'stratus', low],
    [mid < SHEET ? 'altocumulus' : 'altostratus', mid * (1 - low / 100)],
    [high < SHEET ? 'cirrus' : 'cirrostratus', high * (1 - low / 100) * (1 - mid / 100)],
  ];
  return layers
    .filter(([, seen]) => seen >= SEEN)
    .sort((a, b) => b[1] - a[1])
    .map(([kind]) => kind);
}

/**
 * A csapadék hó-hányada a nedves hőmérsékletből: 0 °C alatt hó, 2 °C fölött eső. A nedves
 * hőmérséklet fagypont körül a levegő és a harmatpont közt van, a levegőtől a különbség harmadával.
 */
function snowShare(t: number, dewPoint: number | null): number {
  const wetBulb = t - (t - (dewPoint ?? t)) / 3;
  return Math.min(1, Math.max(0, (2 - wetBulb) / 2));
}
