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
  const hour = time.getUTCHours() + time.getUTCMinutes() / 60;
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
const HORIZON = -0.833;

export interface SunTimes {
  /** `null`: aznap nincs napkelte vagy napnyugta (sarki nappal vagy éjszaka). */
  sunrise: Date | null;
  sunset: Date | null;
  daylightMinutes: number;
}

/** Napkelte, napnyugta és a nappal hossza egy helyi napon (24 óra a helyi éjféltől), percenként. */
export function sunTimes(day: string, lat: number, lon: number, timeZone?: string): SunTimes {
  const [midnight] = localDayBounds(day, timeZone);
  const above = (minute: number) =>
    solarElevation(new Date(midnight + minute * 60_000), lat, lon) - HORIZON;
  let sunrise: Date | null = null;
  let sunset: Date | null = null;
  let daylightMinutes = 0;
  let previous = above(0);
  for (let minute = 1; minute <= 1440; minute++) {
    const current = above(minute);
    if (current > 0) daylightMinutes++;
    if (previous <= 0 && current > 0) sunrise ??= crossing(minute, previous, current);
    if (previous > 0 && current <= 0) sunset = crossing(minute, previous, current);
    previous = current;
  }
  return { sunrise, sunset, daylightMinutes };

  function crossing(minute: number, before: number, after: number): Date {
    const fraction = before / (before - after); // lineárisan a két perc között
    return new Date(midnight + (minute - 1 + fraction) * 60_000);
  }
}
