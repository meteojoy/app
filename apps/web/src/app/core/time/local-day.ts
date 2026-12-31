/**
 * Helyi naptári napok. A felület a böngésző időzónájában mutatja a napokat; a pipeline napi értékei
 * UTC-naposak, de a nappali tevékenységek világos órái Európában egy UTC-napon belül vannak, így a D
 * helyi nap értéke a D UTC-nap értéke. A `timeZone` a teszteknek kell, különben a böngészőé.
 */

const DAY_MS = 86_400_000;
const formats = new Map<string | undefined, Intl.DateTimeFormat>();

/**
 * A helyi falióra-idő ms-ben, UTC-ként ábrázolva: így minden helyi nap pontosan 24 óra, és a dátuma
 * az ISO-alak eleje. A DST-váltáskor egy óra kimarad vagy ismétlődik.
 */
export function wallClock(time: number, timeZone?: string): number {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formats.set(timeZone, format);
  }
  const parts = format.formatToParts(time);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
}

/** A helyi naptári nap (`YYYY-MM-DD`), amelyre az időpont esik. */
export const localDay = (time: number, timeZone?: string): string =>
  new Date(wallClock(time, timeZone)).toISOString().slice(0, 10);

/** A helyi nap kezdete és vége (ms); a DST-váltás napja 23 vagy 25 órás. */
export function localDayBounds(day: string, timeZone?: string): [number, number] {
  const midnight = Date.parse(day); // a dátum-alak UTC-éjfélként értelmeződik
  return [localMidnight(midnight, timeZone), localMidnight(midnight + DAY_MS, timeZone)];
}

/** A helyi éjfél: a UTC-éjfél az eltolással visszatolva; másodszor az éjfélkori eltolással. */
function localMidnight(utcMidnight: number, timeZone?: string): number {
  let time = utcMidnight;
  for (let pass = 0; pass < 2; pass++) time = utcMidnight - (wallClock(time, timeZone) - time);
  return time;
}

/** Időpont kiírása: minden nyelven 0–24 óra, AM/PM nélkül. Minden látható óra ezen át készül. */
export function clockFormat(
  lang: string,
  options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' },
): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(lang, { ...options, hourCycle: 'h23' });
}

/** A nap teljes neve: „szombat, január 2.”. */
export const longDay = (day: string | undefined, lang: string): string =>
  day
    ? new Intl.DateTimeFormat(lang, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(day))
    : '';
