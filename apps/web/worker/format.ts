/** Dátumok, számok és színek a hegységoldalakhoz; a napok `YYYY-MM-DD` alakban járnak. */

export const LANGS = ['hu', 'en'] as const;
export type Lang = (typeof LANGS)[number];

const TIME_ZONE = 'Europe/Budapest';
const DAY_MS = 86_400_000;

/** Naptári nap a hegységek idejében; a `sv` nyelv alakja éppen `YYYY-MM-DD`. */
export const localDay = (at: number) =>
  new Intl.DateTimeFormat('sv', { timeZone: TIME_ZONE }).format(at);

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

/** 0: vasárnap … 6: szombat. */
export const weekday = (date: string) => new Date(date).getUTCDay();

export const format = (date: string, lang: Lang, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(lang, { ...options, timeZone: 'UTC' }).format(new Date(date));

export const monthDay = (date: string, lang: Lang) =>
  format(date, lang, { month: 'long', day: 'numeric' });

export const dateTime = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang, {
    dateStyle: 'long',
    timeStyle: 'short',
    hourCycle: 'h23',
    timeZone: TIME_ZONE,
  }).format(new Date(iso));

/** A legjobb idősáv: „10–14”. */
export function hours([start, end]: readonly [string, string]): string {
  const hour = new Intl.DateTimeFormat('en', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: TIME_ZONE,
  });
  return `${hour.format(new Date(start))}–${hour.format(new Date(end))}`;
}

/** Kerekítve, a nyelv tizedesjelével és valódi mínuszjellel; a „-0” nulla. */
export const number = (value: number, lang: Lang, digits = 0) =>
  new Intl.NumberFormat(lang).format(Number(value.toFixed(digits)) + 0).replace('-', '−');

export const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Az indexskála (`--mj-index-*`, styles/_tokens.scss). */
const SCALE = [
  [215, 48, 39],
  [252, 141, 89],
  [254, 224, 139],
  [102, 189, 99],
  [0, 104, 55],
] as const;

/** Az index színe, és rajta a fekete vagy fehér szám: amelyik jobban olvasható (mindig ≥ 4,5:1). */
export function chipColors(index: number): { background: string; color: string } {
  const at = Math.min(Math.max(index, 0), 99.99) / 25;
  const [low, high] = [SCALE[Math.floor(at)]!, SCALE[Math.floor(at) + 1]!];
  const rgb = low.map((c, i) => Math.round(c + (high[i]! - c) * (at % 1)));
  const [r, g, b] = rgb.map((c) =>
    c / 255 <= 0.04045 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4,
  );
  const luminance = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return { background: `rgb(${rgb.join(' ')})`, color: luminance > 0.179 ? '#000' : '#fff' };
}

export function chip(index: number): string {
  const { background, color } = chipColors(index);
  return `background:${background};color:${color}`;
}
