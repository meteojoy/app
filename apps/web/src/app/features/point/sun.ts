import { localDayBounds } from '../../core/time/local-day';

/**
 * A nap helyzete egy időpontban (NOAA közelítő képlet; ugyanaz, mint a pipeline sun.py-ja): a
 * deklináció radiánban és a nap óraszöge fokban egy hosszúsági körre.
 */
export function sunPosition(time: Date): {
  declination: number;
  hourAngle: (lon: number) => number;
} {
  const start = Date.UTC(time.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((time.getTime() - start) / 86_400_000);
  const hour = time.getUTCHours() + time.getUTCMinutes() / 60 + time.getUTCSeconds() / 3600;
  const g = ((2 * Math.PI) / 365) * (dayOfYear + (hour - 12) / 24);
  const eqtime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  return {
    declination: decl,
    hourAngle: (lon: number) => (hour * 60 + eqtime + 4 * lon) / 4 - 180,
  };
}

/** A nap magassága fokban egy időpontban és helyen. */
export function solarElevation(time: Date, lat: number, lon: number): number {
  const { declination, hourAngle } = sunPosition(time);
  const h = (hourAngle(lon) * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  const sin =
    Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(h);
  return (Math.asin(Math.min(1, Math.max(-1, sin))) * 180) / Math.PI;
}

/** A látszó napkelte és -nyugta magassága: a fénytörés és a napkorong sugara miatt −0,833°. */
export const HORIZON = -0.833;
/** Az arany óra a fotósok szokásos határai között: a nap −4° és +6° magasságban. */
const GOLDEN: readonly [number, number] = [-4, 6];

export interface TimeRange {
  start: Date;
  end: Date;
}

export interface SunTimes {
  /** `null`: aznap nincs napkelte vagy napnyugta (sarki nappal vagy éjszaka). */
  sunrise: Date | null;
  sunset: Date | null;
  daylightMinutes: number;
  /** Az arany óra sávjai időrendben: általában egy reggel és egy este; télen északon egy, egész nap. */
  golden: TimeRange[];
}

/**
 * Napkelte, napnyugta, a nappal hossza és az arany óra egy helyi napon (24 óra a helyi éjféltől),
 * percenkénti mintavétellel; a határokat a két perc között lineárisan becsüli.
 */
export function sunTimes(day: string, lat: number, lon: number, timeZone?: string): SunTimes {
  const [midnight] = localDayBounds(day, timeZone);
  const elevation = (minute: number) =>
    solarElevation(new Date(midnight + minute * 60_000), lat, lon);
  const golden = (e: number) => e > GOLDEN[0] && e < GOLDEN[1];
  let sunrise: Date | null = null;
  let sunset: Date | null = null;
  let daylightMinutes = 0;
  const ranges: TimeRange[] = [];
  let previous = elevation(0);
  let goldenStart = golden(previous) ? new Date(midnight) : null;
  for (let minute = 1; minute <= 1440; minute++) {
    const current = elevation(minute);
    // ahol a magasság a két perc között átlépi a szintet
    const crossing = (level: number) =>
      new Date(midnight + (minute - 1 + (previous - level) / (previous - current)) * 60_000);
    // a sáv melyik szélén lépett át: lefelé az alsón, felfelé a felsőn kívül
    const edge = (outside: number) => (outside <= GOLDEN[0] ? GOLDEN[0] : GOLDEN[1]);
    if (current > HORIZON) daylightMinutes++;
    if (previous <= HORIZON && current > HORIZON) sunrise ??= crossing(HORIZON);
    if (previous > HORIZON && current <= HORIZON) sunset = crossing(HORIZON);
    if (!golden(previous) && golden(current)) goldenStart = crossing(edge(previous));
    if (golden(previous) && !golden(current) && goldenStart) {
      ranges.push({ start: goldenStart, end: crossing(edge(current)) });
      goldenStart = null;
    }
    previous = current;
  }
  if (goldenStart) ranges.push({ start: goldenStart, end: new Date(midnight + 1440 * 60_000) });
  return { sunrise, sunset, daylightMinutes, golden: ranges };
}
