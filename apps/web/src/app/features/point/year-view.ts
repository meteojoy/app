import { wallClock } from '../../core/time/local-day';
import { verdict } from './point-view';
import { HORIZON, sunPosition } from './sun';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface YearDay {
  /** A helyi naptári nap, UTC-éjfélként ábrázolva (mint a `wallClock`). */
  date: number;
  /** Napkelte és napnyugta helyi órában (0–24); `null`: a nap nem kel fel. */
  light: readonly [number, number] | null;
  /** A napi index: a világos órák átlaga, mint a pipeline `day_mean` értéke. */
  value: number | null;
}

/** Egy világos óra (vagy a napkelte és -nyugta óráinak világos része) a nap oszlopában. */
export interface YearCell {
  day: number;
  from: number;
  to: number;
  value: number;
}

export interface YearView {
  days: YearDay[];
  cells: YearCell[];
  /** A világos órák száma, amelyekre van adat, és közülük a kiválók. */
  daylight: number;
  excellent: number;
}

/**
 * Az elmúlt év rajza: naponként egy oszlop, benne a világos órák indexe. A lépések egyenletesek
 * (3 óra), közöttük lineárisan interpolálunk; hiányzó lépés mellett nincs érték.
 */
export function yearView(
  steps: readonly string[],
  index: readonly (number | null)[],
  lat: number,
  lon: number,
  timeZone?: string,
): YearView {
  const first = Date.parse(steps[0]!);
  const last = Date.parse(steps.at(-1)!);
  const interval = (last - first) / (steps.length - 1);
  const valueAt = (time: number) => {
    const at = (time - first) / interval;
    const [a, b] = [index[Math.floor(at)], index[Math.ceil(at)]];
    return a == null || b == null ? null : a + (b - a) * (at % 1);
  };

  const start = Math.floor(first / DAY) * DAY;
  const view: YearView = { days: [], cells: [], daylight: 0, excellent: 0 };
  for (let date = start; date < last; date += DAY) {
    const day = view.days.length;
    const noon = date + DAY / 2;
    const offset = wallClock(noon, timeZone) - noon; // az óraátállítás éjjel van, ott nincs cella
    const light = daylight(noon, date - offset, lat, lon);
    const column: YearDay = { date, light, value: null };
    view.days.push(column);
    if (!light) continue;
    let [sum, hours] = [0, 0];
    for (let hour = 0; hour < 24; hour++) {
      const [from, to] = [Math.max(hour, light[0]), Math.min(hour + 1, light[1])];
      if (from >= to) continue;
      const middle = hour + 0.5;
      const value = valueAt(date - offset + middle * HOUR);
      if (value === null) continue;
      view.cells.push({ day, from, to, value });
      if (middle < light[0] || middle > light[1]) continue;
      sum += value;
      hours++;
      if (verdict(value) === 4) view.excellent++;
    }
    if (hours > 0) column.value = sum / hours;
    view.daylight += hours;
  }
  return view;
}

/**
 * Napkelte és napnyugta a helyi éjféltől számított órában, a déli deklinációból (percre jó; a
 * `sunTimes` percenkénti mintavétele egy évre lassú volna).
 * ponytail: az éjfélen átnyúló nappalt (Izland júniusban, közép-európai órával) éjfélnél vágja
 */
function daylight(noon: number, midnight: number, lat: number, lon: number): YearDay['light'] {
  const { declination, hourAngle } = sunPosition(new Date(noon));
  const phi = (lat * Math.PI) / 180;
  const cos =
    (Math.sin((HORIZON * Math.PI) / 180) - Math.sin(phi) * Math.sin(declination)) /
    (Math.cos(phi) * Math.cos(declination));
  if (cos >= 1) return null;
  const half = (Math.acos(Math.max(-1, cos)) * 12) / Math.PI;
  const culmination = (noon - midnight) / HOUR - hourAngle(lon) / 15;
  return [Math.max(0, culmination - half), Math.min(24, culmination + half)];
}
