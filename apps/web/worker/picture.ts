/**
 * A beágyazható kép (docs/adr/0020): az index napjai egy hegységre vagy az öt legjobbra, más
 * oldalára, `<img>`-ként. Az `<img>`-be tett SVG semmit sem tölthet be, ezért a betűje a rendszeré,
 * és a méreteknek a legszélesebb rendszerbetűvel is elégnek kell lenniük. Mindig világos: a
 * befogadó oldal témáját nem látja.
 */
import logo from '../src/app/core/brand/logo.json';
import { type Lang, chipColors, dateTime, escape, format } from './format';
import type { Text } from './text';

export const PICTURE_WIDTH = 440;
const MARGIN = 16;
const RIGHT = PICTURE_WIDTH - MARGIN;
/** A rangsorban ennyi hely jut a hegység nevének. */
const NAMES = 176;
const TOP = 104;
const LINE = 16;
/** Egy betű átlagos szélessége a betűmérethez képest, széles rendszerbetűnél (DejaVu Sans). */
const LETTER = 0.62;
const BOLD_LETTER = 0.72;

/** A logó színei: a világos téma tokenjei (styles/_tokens.scss). */
const TOKENS =
  '--mj-text:#15191e;--mj-brand-green:#006837;--mj-brand-sun:#f2a71b;' +
  '--mj-brand-gauge-mid:#fdd35c;--mj-brand-gauge-end:#006837;' +
  '--mj-index-0:#d73027;--mj-index-25:#fc8d59;--mj-index-75:#66bd63';
const { box, shapes }: { box: typeof logo.box; shapes: Shape[] } = logo;
const LOGO = shapes
  .map(
    ({ d, fill = 'none', stroke, width, round }) =>
      `<path d="${d}" style="fill:${fill}` +
      (stroke ? `;stroke:${stroke};stroke-width:${width}` : '') +
      `${round ? ';stroke-linecap:round' : ''}"/>`,
  )
  .join('');

interface Shape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  round?: boolean;
}

export interface Picture {
  t: Text;
  lang: Lang;
  title: string;
  updated: string;
  days: { date: string; weekend: boolean }[];
  /** Egy sor név nélkül: egyetlen hegység, nagyobb számokkal. */
  rows: { name?: string; values: (number | null)[] }[];
}

const rowHeight = (rows: number) => (rows > 1 ? 30 : 48);
export const pictureHeight = (rows: number) => TOP + rows * rowHeight(rows) + 5 * LINE;

export function draw({ t, lang, title, updated, days, rows }: Picture): string {
  const left = rows.length > 1 ? MARGIN + NAMES : MARGIN;
  const step = (RIGHT - left) / days.length;
  const row = rowHeight(rows.length);
  const middle = (i: number) => round(left + (i + 0.5) * step);

  const heads = days.map(({ date, weekend }, i) => {
    const css = `d${weekend ? ' we' : ''}`;
    return (
      `<text class="${css}" x="${middle(i)}" y="${TOP - 22}">${format(date, lang, { weekday: 'short' })}</text>` +
      `<text class="${css}" x="${middle(i)}" y="${TOP - 8}">${format(date, lang, { day: 'numeric' })}</text>`
    );
  });
  const lines = rows.map(({ name, values }, k) => {
    const y = TOP + k * row;
    const base = round(y + row / 2 + (name ? 5 : 7));
    const chips = values.map((value, i) => {
      if (value === null) return `<text class="v" x="${middle(i)}" y="${base}">–</text>`;
      const { background, color } = chipColors(value);
      return (
        `<rect x="${round(left + i * step + 1)}" y="${y + 1}" width="${round(step - 2)}" ` +
        `height="${row - 2}" fill="${background}"/>` +
        `<text class="v" x="${middle(i)}" y="${base}" style="fill:${color}">${value}</text>`
      );
    });
    const label =
      name && `<text x="${MARGIN}" y="${base}" ${size(name, 14, NAMES - 8)}>${escape(name)}</text>`;
    return (label ?? '') + chips.join('');
  });
  // a jelölést jogszabály írja elő, a forrást a CC BY 4.0: a képpel együtt kell utazniuk
  const notes = [
    ...t.notice.split(/(?<=\.) /),
    t.source,
    `${t.updated} ${dateTime(updated, lang)}`,
  ];
  const bottom = TOP + rows.length * row;
  return svg(
    pictureHeight(rows.length),
    title,
    `<text class="t" x="${MARGIN}" y="34" ${size(title, 22, RIGHT - MARGIN, BOLD_LETTER)}>${escape(title)}</text>
<text class="n" x="${MARGIN}" y="54">${escape(t.scale)}</text>
${[...heads, ...lines].join('\n')}
${notes.map((note, i) => `<text class="n" x="${MARGIN}" y="${bottom + 24 + i * LINE}">${escape(note)}</text>`).join('\n')}
<svg x="${RIGHT - 110}" y="42" width="110" height="24" viewBox="${box.x} ${box.y} ${box.width} ${box.height}" style="${TOKENS}">${LOGO}</svg>`,
    rows.length > 1 ? 14 : 20,
  );
}

/** Ha épp nincs adat, a másik oldalán ne törött kép legyen. */
export const emptyPicture = (t: Text) =>
  svg(64, t.unavailableTitle, `<text x="${MARGIN}" y="38">${escape(t.unavailableTitle)}</text>`);

const svg = (height: number, title: string, body: string, numbers = 14) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${PICTURE_WIDTH}" height="${height}" viewBox="0 0 ${PICTURE_WIDTH} ${height}">
<title>${escape(title)}</title>
<style>text{font:14px system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;fill:#15191e}.t,.v,.we{font-weight:600}.v{font-size:${numbers}px;font-variant-numeric:tabular-nums}.v,.d{text-anchor:middle}.d,.n{font-size:12px}.n,.d{fill:#59626c}.we{fill:#15191e}</style>
<rect x=".5" y=".5" width="${PICTURE_WIDTH - 1}" height="${height - 1}" fill="#f3f4f5" stroke="#d5dadf"/>
${body}
</svg>
`;

const round = (value: number) => Math.round(value * 10) / 10;
/** A megadott betűméret, vagy amekkorával a szöveg még elfér. */
const size = (text: string, most: number, width: number, letter = LETTER) =>
  `style="font-size:${round(Math.min(most, width / (text.length * letter)))}px"`;
