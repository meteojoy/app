import { localDay } from '../../core/time/local-day';

const LAST_HOUR = 14;
const LENGTH = 4; // óra, mint a túrázás legjobb ablaka

const clock = (hour: number, minute = '00') => `${String(hour).padStart(2, '0')}:${minute}`;

/**
 * A választható időpontok, félóránként. Lista, mert az `<input type="time">` a böngésző nyelvét
 * követi, és angol telefonon AM/PM-et ír; az app mindig 0–24 órás.
 */
export const TIMES = Array.from({ length: 24 }, (_, hour) => [
  clock(hour),
  clock(hour, '30'),
]).flat();

/** Az űrlap kiinduló idősávja: 10–14 óra; ma, ha még nincs 14 óra, az utolsó négy egész óra. */
export function defaultTimes(day: string, now: Date): { from: string; to: string } {
  const to = day === localDay(now.getTime()) ? Math.min(now.getHours(), LAST_HOUR) : LAST_HOUR;
  return { from: clock(Math.max(to - LENGTH, 0)), to: clock(to) };
}

/**
 * Az észlelés idősávja UTC-ben, vagy a hiba: hiányzó mező, fordított sorrend, még el nem telt idő.
 *
 * ponytail: az óra a böngésző időzónájában értendő, nem a helyében. Az eltérő időzónájú utazás
 * utólag rögzített észlelése 1–2 órát csúszhat; ha sok lesz ilyen, a pont időzónája kell hozzá.
 */
export function observationWindow(
  day: string,
  from: string,
  to: string,
  now: Date,
): { start: string; end: string } | 'incomplete' | 'order' | 'future' {
  const start = new Date(`${day}T${from}`);
  const end = new Date(`${day}T${to}`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'incomplete';
  if (end <= start) return 'order';
  if (end > now) return 'future';
  return { start: start.toISOString(), end: end.toISOString() };
}
