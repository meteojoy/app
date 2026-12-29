/**
 * A hegységek oldalai: kész HTML, JavaScript nélkül, a keresőknek és annak, aki csak a számokat
 * keresi (docs/adr/0018). Tiszta függvények a futás fájljából (`mountains/hiking.json`); a letöltés
 * és a fejlécek: index.ts.
 *
 *   /hu/        /en/        a hegységek rangsora a hétvégére
 *   /hu/bakony  /en/bakony  egy hegység a futás hat napján
 *   /hu/bakony.svg, /hu/top5.svg  ugyanez képként, más honlapokra (picture.ts)
 *   /hu/bakony.ics  ugyanez naptárként, feliratkozáshoz (calendar.ts)
 *   /hu/modszer /en/method  hogyan számoljuk, és mennyit tévedünk (method.ts)
 *   /hu/tudastar  /en/learn  a tudásbázis és alatta a cikkei (learn.ts)
 *   /hu/map     /en/map     a térkép megosztott linkje (share.ts)
 *   /sitemap.xml
 */
import type { MountainDays, MountainIndex, MountainMonths, RangeMonths } from '@meteojoy/contracts';
import { calendar } from './calendar';
import {
  type Lang,
  LANGS,
  addDays,
  chip,
  chipColors,
  dateTime,
  escape,
  format,
  hours,
  localDay,
  number,
  weekday,
} from './format';
import { ARTICLES, FIGURE_CSS, LEARN, PUBLISHED, isPublished } from './learn';
import { CHANGED, METHOD } from './method';
import { type Picture, PICTURE_WIDTH, draw, pictureHeight } from './picture';
import { type DayText, TEXT, type Text, WHERE, type WeatherText } from './text';

export const ORIGIN = 'https://meteojoy.com';
/** Ennyi napra előre ingyenes az előrejelzés: egy nap ennyivel korábban jelenik meg. */
const DAYS_AHEAD = 5;
/** Ha a legjobb hely sem éri el, a rangsor kimondja (ugyanaz, mint a heti képen). */
const GOOD = 50;
const NEARBY_KM = 150;
const NEARBY_ROWS = 5;
const TOP = 5;

export interface Data {
  index: MountainIndex;
  /** A közzététel ideje, ISO. */
  updated: string;
  /** Az elmúlt év jó és kiváló napjai; nélküle az a rész kimarad. */
  months?: MountainMonths;
}

/** Egy nap és a sorszáma a fájl tömbjeiben. */
interface Day {
  date: string;
  i: number;
}

type Range = MountainDays & { id: string };

interface Context {
  t: Text;
  lang: Lang;
  updated: string;
  months?: MountainMonths;
  ranges: Range[];
  /** A fájl napjai a mai naptól. */
  days: Day[];
  /** A hétvége még hátralévő napjai, akár benne vannak a fájlban, akár nem. */
  weekend: string[];
  /** A hétvégéből a fájlban lévő napok; ha egy sincs, az összes nap. */
  focus: Day[];
  today: string;
  now: number;
}

export interface Address {
  lang: Lang;
  /** A hegység azonosítója, `METHOD_ID`, `LEARN_ID`, egy cikké vagy `MAP_ID`; nélküle a rangsor. */
  id?: string;
  /** A beágyazható kép, nem az oldal; a rangsoré `TOP_ID`. */
  svg?: boolean;
  /** A feliratkozható naptár; csak hegységnek van. */
  ics?: boolean;
}

/** A rögzített szövegű oldalak; a címük nyelvenként más. */
export const METHOD_ID = 'method';
const LEARN_ID = 'learn';
const TEXT_PATHS: Record<string, Record<Lang, string>> = {
  [METHOD_ID]: { hu: 'modszer', en: 'method' },
  [LEARN_ID]: LEARN.path,
  ...Object.fromEntries(Object.entries(ARTICLES).map(([id, { path }]) => [id, path])),
};
/** A tudásbázis oldala-e; ezek a megjelenésük előtt nem érhetők el. */
export const isLearn = (id = '') => id === LEARN_ID || Object.hasOwn(ARTICLES, id);
/** A megosztott térképlink (share.ts); hegység nem kaphatja ezt az azonosítót. */
export const MAP_ID = 'map';
const TOP_ID = 'top5';

const path = ({ lang, id = '', svg, ics }: Address) =>
  `/${lang}/${svg ? `${id || TOP_ID}.svg` : ics ? `${id}.ics` : (TEXT_PATHS[id]?.[lang] ?? id)}`;

/** `/hu/`, `/en/bakony`, `/hu/bakony.svg`, `/hu/bakony.ics`; más címre `null`. A záró perjel hibája is itt derül ki (`canonical`). */
export function parse(pathname: string): (Address & { canonical: string }) | null {
  const [, prefix, rest] = /^\/(hu|en)\/(.+?)\/?$/.exec(pathname) ?? [];
  const text = Object.entries(TEXT_PATHS).find(([, p]) => p.hu === rest || p.en === rest);
  if (text) {
    const address = { lang: prefix as Lang, id: text[0] };
    return { ...address, canonical: path(address) };
  }
  const match = /^\/(hu|en)(?:\/([a-z0-9-]+)(\.svg|\.ics)?)?\/?$/.exec(pathname);
  if (match?.[3] === '.ics') {
    if (match[2] === METHOD_ID || match[2] === MAP_ID) return null;
    const address = { lang: match[1] as Lang, id: match[2], ics: true };
    return { ...address, canonical: path(address) };
  }
  if (match?.[3]) {
    const id = match[2] === TOP_ID ? undefined : match[2];
    const address = { lang: match[1] as Lang, id, svg: true };
    return { ...address, canonical: path(address) };
  }
  if (!match) return null;
  const address = { lang: match[1] as Lang, id: match[2] };
  return { ...address, canonical: path(address) };
}

/** Hibát dob, ha a fájl napjai már elmúltak. */
function contextOf(lang: Lang, { index, updated, months }: Data, now: number): Context {
  const today = localDay(now);
  const days = index.days.map((date, i) => ({ date, i })).filter(({ date }) => date >= today);
  if (!days.length) throw new Error(`the run ${index.run_id} is over`);
  // vasárnap a „hétvége” már csak a mai nap
  const saturday = addDays(today, (6 - weekday(today)) % 7);
  const weekend = weekday(today) === 0 ? [today] : [saturday, addDays(saturday, 1)];
  const known = days.filter(({ date }) => weekend.includes(date));
  const ranges = Object.entries(index.mountains)
    .filter(([id]) => hasPage(id))
    .map(([id, range]) => ({ ...range, id }));
  return {
    t: TEXT[lang],
    lang,
    updated,
    months,
    ranges,
    days,
    weekend,
    focus: known.length ? known : days,
    today,
    now,
  };
}

/** Az oldal HTML-je; `null`, ha nincs ilyen hegység. */
export function page({ lang, id }: Address, data: Data, now: number): string | null {
  const context = contextOf(lang, data, now);
  if (!id) return hub(context);
  const range = context.ranges.find((r) => r.id === id);
  return range ? rangePage(context, range) : null;
}

/** A hegység naptára, naponként egy esemény: „Bakony 86 · kiváló”; `null`, ha nincs ilyen hegység. */
export function feed({ lang, id }: Address, data: Data, now: number): string | null {
  const { t, ranges, days, updated } = contextOf(lang, data, now);
  const range = ranges.find((r) => r.id === id);
  if (!range) return null;
  const name = range.name[lang];
  const url = ORIGIN + path({ lang, id });
  // a jelölést jogszabály írja elő, a forrást a CC BY 4.0: az eseménnyel együtt kell utazniuk
  const notes = [t.notice, t.source, `${t.updated} ${dateTime(updated, lang)}`, url].join('\n');
  return calendar({
    id: `${id}-${lang}`,
    name: t.calendarName(name),
    url,
    updated,
    days: days
      .filter((day) => valueOn(range, day) !== null)
      .map((day) => {
        const { value, verdict } = dayText(t, range, day);
        return {
          date: day.date,
          next: addDays(day.date, 1),
          title: `${name} ${value} · ${verdict}`,
          text: [dayWeather(t, lang, range, day), notes].filter(Boolean).join('\n\n'),
        };
      }),
  });
}

/** Feliratkozás a naptárra; csukva egyetlen sor. */
function subscribe(t: Text, address: Address, name: string): string {
  const feed = `${ORIGIN.replace('https', '')}${path({ ...address, ics: true })}`;
  const google = `https://www.google.com/calendar/render?cid=${encodeURIComponent(`webcal${feed}`)}`;
  return `<details>
<summary>${t.calendar}</summary>
<p>${escape(t.calendarText(name))}</p>
<p class="links"><a href="webcal${feed}">${t.calendarApp}</a> <a href="${google}">${t.calendarGoogle}</a></p>
<p>${t.calendarUrl}</p>
<pre>https${feed}</pre>
</details>`;
}

/** A beágyazható kép; `null`, ha nincs ilyen hegység. */
export function picture({ lang, id }: Address, data: Data, now: number): string | null {
  const { t, updated, ranges, days, weekend, focus } = contextOf(lang, data, now);
  const range = ranges.find((r) => r.id === id);
  if (id && !range) return null;
  const top = range ? [range] : ranked(ranges, focus).slice(0, TOP);
  const rows: Picture['rows'] = top.map((r) => ({
    name: range ? undefined : r.name[lang],
    values: days.map((d) => valueOn(r, d)),
  }));
  return draw({
    t,
    lang,
    title: range ? t.pictureTitle(whereOf(range, lang)) : t.hubTitle,
    updated,
    days: days.map(({ date }) => ({ date, weekend: weekend.includes(date) })),
    rows,
  });
}

/** A kép a kész kóddal, amelyet más a saját honlapjára másolhat; csukva egyetlen sor. */
function embed(t: Text, address: Address, rows: number): string {
  const image = path({ ...address, svg: true });
  const size = `width="${PICTURE_WIDTH}" height="${pictureHeight(rows)}"`;
  // csak a márkanév, mert a kulcsszavas link a beágyazott elemekben a Google szerint spam
  const code =
    `<a href="${ORIGIN}${path(address)}"><img src="${ORIGIN}${image}" alt="MeteoJoy" ` +
    `${size} style="max-width:100%;height:auto"></a>`;
  return `<details>
<summary>${t.embed}</summary>
<p><img src="${image}" alt="${t.embedAlt}" ${size} loading="lazy"></p>
<p>${t.embedText}</p>
<pre>${escape(code)}</pre>
<p class="note">${t.embedNote}</p>
</details>`;
}

export function sitemap({ index, updated }: Data, now: number): string {
  const texts = Object.keys(TEXT_PATHS).filter((id) => !isLearn(id) || isPublished(now));
  const urls = [undefined, ...texts, ...Object.keys(index.mountains).filter(hasPage)].flatMap(
    (id) =>
      LANGS.map(
        (lang) =>
          `<url><loc>${ORIGIN}${path({ lang, id })}</loc>` +
          `<lastmod>${id === METHOD_ID ? CHANGED : isLearn(id) ? PUBLISHED : updated}</lastmod>` +
          LANGS.map(
            (l) =>
              `<xhtml:link rel="alternate" hreflang="${l}" href="${ORIGIN}${path({ lang: l, id })}"/>`,
          ).join('') +
          '</url>',
      ),
  );
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ' +
    `xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
  );
}

/** A módszer oldala; a futás adata nem kell hozzá. */
export function methodPage(lang: Lang): string {
  const t = TEXT[lang];
  const { title, description, heading, main } = METHOD[lang];
  const address = { lang, id: METHOD_ID };
  return layout({
    address,
    t,
    title,
    description,
    crumbs: [
      [t.ranges, path({ lang })],
      [t.method, path(address)],
    ],
    main: `\n<h1>${heading}</h1>${main}`,
  });
}

/** A tudásbázis gyűjtőoldala vagy egy cikke; a megjelenése idejét a hívó nézi. */
export function learnPage({ lang, id = LEARN_ID }: Address): string {
  const t = TEXT[lang];
  const learn = LEARN[lang];
  const address = { lang, id };
  const article = ARTICLES[id]?.[lang];
  const { title, description, heading } = article ?? learn;
  const list = Object.entries(ARTICLES).map(
    ([key, { [lang]: a }]) =>
      `<h2><a href="${path({ lang, id: key })}">${a.name}</a></h2>\n<p>${a.description}</p>`,
  );
  return layout({
    address,
    t,
    title,
    description,
    crumbs: [
      [learn.name, path({ lang, id: LEARN_ID })],
      ...(article ? [[article.name, path(address)] as [string, string]] : []),
    ],
    main: `\n<h1>${heading}</h1>${article?.main ?? `\n<p>${learn.lead}</p>\n${list.join('\n')}`}`,
    css: article && FIGURE_CSS,
    source: `<p><strong>${learn.notice}</strong></p>\n${article?.source ?? ''}`,
  });
}

/** Link a tudásbázisra a hegységek oldalairól; a megjelenése előtt üres. */
const learnLink = ({ t, lang, now }: Context) =>
  isPublished(now) ? ` <a href="${path({ lang, id: LEARN_ID })}">${t.learn}</a>` : '';

/** Az adat nélküli válasz oldala (503). */
export function unavailable(address: Address): string {
  const t = TEXT[address.lang];
  return layout({
    address,
    t,
    title: `${t.unavailableTitle} | MeteoJoy`,
    main: `<h1>${t.unavailableTitle}</h1><p>${t.unavailable} <a href="/">${t.map}</a></p>`,
  });
}

// ---- egy hegység

function rangePage(context: Context, range: Range): string {
  const { t, lang, days, focus } = context;
  const name = range.name[lang];
  const where = whereOf(range, lang);
  const best = bestOf(range, focus);
  const map = `/?${new URLSearchParams({
    a: 'hiking',
    d: (best ?? days[0]!).date,
    lat: String(range.lat),
    lon: String(range.lon),
    z: '9',
    lang,
  })}`;
  return layout({
    address: { lang, id: range.id },
    t,
    title: t.rangeHead(name),
    description: t.rangeDescription(where, range.peak?.name[lang]),
    crumbs: [
      [t.ranges, path({ lang })],
      [name, path({ lang, id: range.id })],
    ],
    updated: context.updated,
    osm: !!range.peak,
    main: `
<h1>${escape(t.rangeTitle(name))}</h1>
<section>
<h2>${escape(t.weekendQuestion(where))}</h2>
${weekendText(context, range, where)
  .map((p) => `<p>${escape(p)}</p>`)
  .join('\n')}
</section>
<section>
<h2>${t.days(days.length)}</h2>
${rangeTable(context, range)}
<p class="note">${t.note}</p>
</section>
<section>
<h2>${t.nearby}</h2>
${nearby(context, range)}
</section>
${monthsSection(context, range, where)}
${subscribe(t, { lang, id: range.id }, name)}
${embed(t, { lang, id: range.id }, 1)}
<p class="links"><a href="${path({ lang })}">${t.all}</a> <a href="${escape(map)}">${t.map}</a>${learnLink(context)}</p>`,
  });
}

/** Az első mondat a válasz; utána az időjárás naponként, és ami még hiányzik. */
function weekendText(context: Context, range: Range, where: string): string[] {
  const { t, lang, days, weekend, today } = context;
  const known = days.filter((d) => weekend.includes(d.date) && valueOn(range, d) !== null);
  const [a, b] = known.map((d) => dayText(t, range, d));
  const missing = weekend.filter((date) => !days.some((d) => d.date === date));
  const arrivals = missing.map((date) => {
    const from = addDays(date, -DAYS_AHEAD);
    return t.arrives(date, from > today ? from : null);
  });

  const lead = [a && (b ? t.two(a, b, where) : t.one(a, where)), ...arrivals];
  const best = bestOf(range, days);
  const weekendBest = Math.max(-1, ...known.map((d) => valueOn(range, d)!));
  if (best && valueOn(range, best)! > weekendBest) lead.push(t.best(dayText(t, range, best)));

  const weather = known.map((d) => dayWeather(t, lang, range, d));
  return [lead.filter(Boolean).join(' '), ...weather].filter(Boolean);
}

/** Egy nap időjárása mondatban, és ami a legtöbbet rontja; adat nélkül üres. */
function dayWeather(t: Text, lang: Lang, range: Range, day: Day): string {
  const text = weatherText(t, lang, range, day);
  return [text && t.weather(text), limitingText(t, range, day)].filter(Boolean).join(' ');
}

function weatherText(
  t: Text,
  lang: Lang,
  { weather }: Range,
  { date, i }: Day,
): WeatherText | null {
  const low = weather?.t_min[i];
  const high = weather?.t_max[i];
  const gust = weather?.gust[i];
  if (!weather || low == null || high == null || gust == null) return null;
  const rain = weather.precip[i] ?? 0;
  const window = weather.window[i];
  return {
    on: t.onShort(date),
    t: [number(low, lang), number(high, lang)],
    rain: rain >= 0.1 ? number(rain, lang, 1) : null,
    gust: number(gust, lang),
    sunshine: number(weather.sunshine[i] ?? 0, lang),
    window: window ? hours(window) : null,
  };
}

/**
 * Ami a legtöbbet rontja a napot; kiváló napnál nincs miről beszélni. A hőérzetnél a hőmérséklet
 * dönti el, hogy hideg vagy meleg: az ideális sáv közepe 16 °C.
 */
function limitingText(t: Text, range: Range, day: Day): string | null {
  const { weather } = range;
  const factor = weather?.limiting[day.i];
  if (!factor || valueOn(range, day)! >= 80) return null;
  const key =
    factor === 'temperature' ? ((weather.t_max[day.i] ?? 0) < 16 ? 'cold' : 'heat') : factor;
  return t.limiting[key] ?? null;
}

function rangeTable(context: Context, range: Range): string {
  const { t, lang, days, weekend } = context;
  const { weather, peak, predictability } = range;
  const row = (label: string, cell: (i: number) => string | null | undefined) =>
    `<tr><th scope="row">${label}</th>` +
    days
      .map((d) => `<td${weekend.includes(d.date) ? ' class="we"' : ''}>${cell(d.i) ?? '–'}</td>`)
      .join('') +
    '</tr>';
  const numbers = (label: string, values: (number | null)[], digits = 0) =>
    row(label, (i) => (values[i] == null ? null : number(values[i], lang, digits)));

  const rows = [indexRow(context, t.index, range)];
  if (weather)
    rows.push(
      numbers(t.tMax, weather.t_max),
      numbers(t.tMin, weather.t_min),
      numbers(t.precip, weather.precip, 1),
      numbers(t.gust, weather.gust),
      numbers(t.sunshine, weather.sunshine),
      row(t.window, (i) => weather.window[i] && hours(weather.window[i])),
    );
  if (predictability) rows.push(numbers(t.share, predictability));
  const summit = peak && [
    numbers(t.tMax, peak.t_max),
    numbers(t.tMin, peak.t_min),
    numbers(t.wind, peak.wind),
    numbers(t.gust, peak.gust),
  ];
  return `<div class="wide" tabindex="0" role="region" aria-label="${t.days(days.length)}">
<table>
<thead>${dayHeads(context, t.day)}</thead>
<tbody>${rows.join('\n')}</tbody>${
    summit
      ? `
<tbody><tr class="group"><th scope="rowgroup" colspan="${days.length + 1}">${escape(
          t.summit(peak.name[lang], number(peak.elevation, lang)),
        )}</th></tr>
${summit.join('\n')}</tbody>`
      : ''
  }
</table>
</div>`;
}

function dayHeads({ lang, days, weekend }: Context, label: string, extra = ''): string {
  const cells = days.map(({ date }) => {
    const short = format(date, lang, { weekday: 'short' });
    // keskeny kijelzőn a hónap nem fér ki, a hat nap viszont igen (.month)
    const day = format(date, lang, { month: 'short', day: 'numeric' }).replace(
      /[^\d\s]+\s|\s?[^\d\s.]+$/,
      '<span class="month">$&</span>',
    );
    const css = weekend.includes(date) ? ' class="we"' : '';
    return `<th scope="col"${css}><time datetime="${date}">${short}<br>${day}</time></th>`;
  });
  return `<tr><th scope="col">${label}</th>${extra}${cells.join('')}</tr>`;
}

function indexRow({ days }: Pick<Context, 'days'>, head: string, range: Range, extra = ''): string {
  const cells = days.map((day) => {
    const value = valueOn(range, day);
    return value === null ? '<td>–</td>' : `<td class="i" style="${chip(value)}">${value}</td>`;
  });
  return `<tr><th scope="row">${head}</th>${extra}${cells.join('')}</tr>`;
}

/** A közeli hegységek, ahol a hétvége jobbik napja jobb, mint itt. */
function nearby(context: Context, range: Range): string {
  const { t, lang, focus } = context;
  const here = Math.max(-1, ...focus.map((d) => valueOn(range, d) ?? -1));
  const better = ranked(context.ranges, focus)
    .map((r) => ({ r, km: distance(range, r) }))
    .filter(({ r, km }) => km <= NEARBY_KM && valueOn(r, bestOf(r, focus)!)! > here)
    .slice(0, NEARBY_ROWS);
  if (!better.length) return `<p>${t.nearbyNone(NEARBY_KM)}</p>`;
  const rows = better.map(({ r, km }) =>
    indexRow({ days: focus }, link(r, lang), r, `<td>${km} km</td>`),
  );
  const head = dayHeads({ ...context, days: focus }, t.range, `<th scope="col">${t.distance}</th>`);
  return `<table class="near"><thead>${head}</thead><tbody>${rows.join('\n')}</tbody></table>`;
}

/** Hónaponként hány jó és kiváló nap volt az elmúlt évben; üres, ha a hegységről nincs adat. */
function monthsSection({ t, lang, months }: Context, range: Range, where: string): string {
  const counts = months?.mountains[range.id];
  if (!months || !counts) return '';
  const [good, excellent] = [70, 90].map((index) => chipColors(index).background);
  const rows = counts.excellent.map((n, i) => {
    const least = counts.good[i]!;
    const share = (value: number) => `${Math.round((100 * value) / Math.max(1, counts.days[i]!))}%`;
    const bar = `linear-gradient(90deg,${excellent} ${share(n)},${good} 0 ${share(least)},transparent 0)`;
    const name = format(`2026-${String(i + 1).padStart(2, '0')}-01`, lang, { month: 'long' });
    return (
      `<tr><th scope="row">${name}</th><td>${n}</td><td>${least}</td>` +
      `<td class="bar" aria-hidden="true"><div style="background:${bar}"></div></td></tr>`
    );
  });
  const day = (date: string) =>
    format(date, lang, { year: 'numeric', month: 'long', day: 'numeric' });
  return `<section>
<h2>${escape(t.monthsQuestion(where))}</h2>
<p>${escape(monthsText(t, counts, where))}</p>
<table class="months"><thead><tr><th scope="col">${t.month}</th><th scope="col">${t.excellentDays}</th><th scope="col">${t.goodDays}</th><td aria-hidden="true"></td></tr></thead>
<tbody>${rows.join('\n')}</tbody></table>
<p class="note">${t.monthsNote}</p>
<p class="note">${t.monthsSource(day(months.first), day(months.last))}</p>
</section>`;
}

/**
 * Az évszak, amikor a napok többsége kiváló; ha az nem egybefüggő, a legjobb és a legrosszabb
 * hónap. Egy hónapot azért nem emelünk ki az évszakon belül, mert a szomszédos hónapok különbsége
 * többnyire a darabszám hibáján belül van.
 */
function monthsText(t: Text, { days, excellent }: RangeMonths, where: string): string {
  const most = excellent.map((n, i) => 2 * n > days[i]!);
  const starts = most.flatMap((is, i) => (is && !most[(i + 11) % 12] ? [i] : []));
  const span = (from: number, to: number): [number, number] => {
    const values = Array.from({ length: ((to - from + 12) % 12) + 1 }, (_, k) => {
      return excellent[(from + k) % 12]!;
    });
    return [Math.min(...values), Math.max(...values)];
  };
  if (starts.length === 1) {
    const from = starts[0]!;
    const next = most.findIndex((is, i) => !is && most[(i + 11) % 12]);
    const high: [number, number] = [from, (next + 11) % 12];
    const low: [number, number] = [next, (from + 11) % 12];
    return t.season({ high, low, highDays: span(...high), lowDays: span(...low) }, where);
  }
  const known = excellent.map((n, i): [number, number] => [i, n]).filter(([i]) => days[i]! > 0);
  const sorted = known.sort((a, b) => b[1] - a[1]);
  return t.bestMonth(sorted[0]!, sorted.at(-1)!, where);
}

// ---- a rangsor

function hub(context: Context): string {
  const { t, lang, focus, weekend, days } = context;
  const ranges = ranked(context.ranges, focus);
  const top = ranges[0];
  if (!top) throw new Error('no mountain range has a value');
  const day = bestOf(top, focus)!;
  const best = dayText(t, top, day);
  const where = whereOf(top, lang);
  const known = focus.filter((d) => weekend.includes(d.date));
  const lead = !known.length
    ? t.hubNext(best, where)
    : best.value >= GOOD
      ? t.hubGood(best, where)
      : t.hubPoor(best, where);
  const missing = weekend.filter((date) => !days.some((d) => d.date === date));
  const arrivals = missing.map((date) => {
    const from = addDays(date, -DAYS_AHEAD);
    return t.arrives(date, from > context.today ? from : null);
  });
  const weather = known.map((d) => overview(context, d)).filter(Boolean);
  const table = ranges.map((r) => indexRow(context, link(r, lang), r)).join('\n');
  return layout({
    address: { lang },
    t,
    title: t.hubHead(ranges.length),
    description: t.hubDescription(ranges.length),
    crumbs: [[t.ranges, path({ lang })]],
    updated: context.updated,
    main: `
<h1>${t.hubTitle}</h1>
<p>${escape([lead, ...arrivals].join(' '))}</p>
${weather.length ? `<p>${weather.join(' ')}</p>` : ''}
<section>
<h2>${t.hubTable}</h2>
<div class="wide" tabindex="0" role="region" aria-label="${t.hubTable}">
<table class="rank"><thead>${dayHeads(context, t.range)}</thead><tbody>${table}</tbody></table>
</div>
<p class="note">${t.hubNote}</p>
</section>
${embed(t, { lang }, TOP)}
<p class="links"><a href="/?a=hiking&amp;lang=${lang}">${t.map}</a>${learnLink(context)}</p>`,
  });
}

/** A hegyek egy napja együtt: hőmérséklet, és hány helyen lesz csapadék vagy erős szél. */
function overview({ t, lang, ranges }: Context, { date, i }: Day): string | null {
  const known = ranges.flatMap(({ weather }) =>
    weather && weather.t_min[i] != null && weather.t_max[i] != null
      ? {
          low: weather.t_min[i],
          high: weather.t_max[i],
          rain: weather.precip[i],
          gust: weather.gust[i],
        }
      : [],
  );
  if (!known.length) return null;
  return t.hubWeather({
    on: t.onShort(date),
    t: [
      number(Math.min(...known.map((k) => k.low)), lang),
      number(Math.max(...known.map((k) => k.high)), lang),
    ],
    count: known.length,
    wet: known.filter((k) => (k.rain ?? 0) >= 1).length,
    windy: known.filter((k) => (k.gust ?? 0) >= 60).length,
  });
}

// ---- közös

/** A fájlban Európa többi hegyvidéke is benne van, a térkép rangsorához; oldaluk nincs. */
const hasPage = (id: string) => Object.hasOwn(WHERE, id);
/** „a Bakonyban” */
const whereOf = ({ id }: Range, lang: Lang) => WHERE[id]![lang];

const valueOn = (range: Range, { i }: Day) => range.index[i] ?? null;

/** A napok közül a legjobb indexű; egyenlőségnél a korábbi. */
function bestOf(range: Range, days: readonly Day[]): Day | null {
  const known = days.filter((d) => valueOn(range, d) !== null);
  return known.reduce<Day | null>(
    (best, d) => (best && valueOn(range, best)! >= valueOn(range, d)! ? best : d),
    null,
  );
}

/** A heti kép sorrendje: a jobbik nap, egyenlőségnél az összeg, aztán a név. */
function ranked(ranges: readonly Range[], days: readonly Day[]): Range[] {
  const values = (r: Range) => days.map((d) => valueOn(r, d) ?? -1);
  const sum = (r: Range) => values(r).reduce((a, b) => a + b, 0);
  return ranges
    .filter((r) => bestOf(r, days))
    .sort(
      (a, b) =>
        Math.max(...values(b)) - Math.max(...values(a)) ||
        sum(b) - sum(a) ||
        a.name.hu.localeCompare(b.name.hu, 'hu'),
    );
}

const dayText = (t: Text, range: Range, day: Day): DayText => {
  const value = valueOn(range, day)!;
  return { on: t.on(day.date), verdict: t.verdict[Math.min(4, Math.floor(value / 20))]!, value };
};

const link = (range: Range, lang: Lang) =>
  `<a href="${path({ lang, id: range.id })}">${escape(range.name[lang])}</a>`;

/** Légvonalban, egész km; néhány száz km-en a közelítés hibája 1% alatt van. */
function distance(a: Range, b: Range): number {
  const scale = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.round(Math.hypot(a.lat - b.lat, (a.lon - b.lon) * scale) * 111.2);
}

interface Layout {
  address: Address;
  t: Text;
  title: string;
  main: string;
  description?: string;
  /** Morzsamenü: [név, útvonal]. */
  crumbs?: [string, string][];
  updated?: string;
  osm?: boolean;
  css?: string;
  /** A lábléc jelölése és forrása, ha nem a modellek adata van az oldalon. */
  source?: string;
}

function layout(content: Layout): string {
  const { address, t, title, main, description, crumbs, updated, osm, css = '', source } = content;
  const { lang, id } = address;
  const other = LANGS.find((l) => l !== lang)!;
  const url = ORIGIN + path(address);
  // csak a kész oldal kerül a keresőkbe, a hibaoldal nem
  const head = description
    ? `<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
${LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN}${path({ lang: l, id })}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${ORIGIN}${path({ lang: 'en', id })}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MeteoJoy">
<meta property="og:locale" content="${t.locale}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}${t.shareImage}">
<script type="application/ld+json">${structured(crumbs ?? [])}</script>`
    : '<meta name="robots" content="noindex">';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
${head}
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="preload" as="font" type="font/woff2" href="/fonts/plex-sans-latin.woff2" crossorigin>
<style>${CSS}${css}</style>
</head>
<body>
<header>
<a class="brand" href="/"><img src="/favicon.svg" alt="" width="28" height="28">MeteoJoy</a>
<nav><a href="/${lang}/">${t.ranges}</a><a href="${path({ lang: other, id })}" lang="${other}" hreflang="${other}">${other === 'hu' ? 'Magyar' : 'English'}</a></nav>
</header>
<main>${main}
</main>
<footer>
${
  source ??
  `<p><strong>${t.notice}</strong></p>
<p>${t.source}${osm ? ` ${t.osm}` : ''}${updated ? ` ${t.updated} <time datetime="${updated}">${dateTime(updated, lang)}</time>.` : ''}</p>`
}
<p class="links"><a href="${path({ lang, id: METHOD_ID })}">${t.method}</a> <a href="/terms?lang=${lang}">${t.terms}</a> <a href="/privacy?lang=${lang}">${t.privacy}</a></p>
</footer>
</body>
</html>
`;
}

/** schema.org: a webhely neve és a morzsamenü; a `<` kódolva, hogy ne zárhassa le a szkriptet. */
function structured(crumbs: [string, string][]): string {
  const graph = [
    { '@type': 'WebSite', name: 'MeteoJoy', url: `${ORIGIN}/` },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [['MeteoJoy', '/'], ...crumbs].map(([name, item], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name,
        item: ORIGIN + item,
      })),
    },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll(
    '<',
    '\\u003c',
  );
}

/** Az app nélkül töltődik be, ezért a tokenek értékei ide másolva (styles/_tokens.scss). */
export const CSS = `
@font-face{font-family:Plex;src:url(/fonts/plex-sans-latin.woff2) format('woff2');font-weight:100 700;font-stretch:85% 100%;font-display:swap;unicode-range:U+0000-00FF,U+2000-206F,U+2212}
@font-face{font-family:Plex;src:url(/fonts/plex-sans-latin-ext.woff2) format('woff2');font-weight:100 700;font-stretch:85% 100%;font-display:swap;unicode-range:U+0100-02BA}
:root{color-scheme:light dark;--text:light-dark(#15191e,#e6e9ec);--muted:light-dark(#59626c,#9aa4ae);--line:light-dark(#d5dadf,#2a323b);--weekend:light-dark(#e6e9ec,#1c232a)}
*{box-sizing:border-box}
body{max-width:46rem;margin:0 auto;padding:0 1rem 2rem;font:400 1rem/1.5 Plex,system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--text);background:light-dark(#f3f4f5,#0e1216)}
a{color:inherit;text-underline-offset:.15em}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;border-bottom:1px solid var(--text)}
header a{display:inline-flex;align-items:center;min-height:44px;text-decoration:none}
nav{display:flex;gap:1.25rem}
.brand{gap:.5rem;font-size:1.125rem;font-weight:600;font-stretch:85%}
h1,h2{font-weight:600;font-stretch:85%;text-wrap:balance}
h1{margin:1.5rem 0 .75rem;font-size:clamp(1.75rem,6vw,2.5rem);line-height:1.1}
h2{margin:2rem 0 .5rem;font-size:1.25rem;line-height:1.25}
p,ul{margin:0 0 .75rem;max-width:40rem}
ul{padding-left:1.25rem}
li{margin-bottom:.25rem}
.wide{overflow-x:auto}
table{width:100%;border-collapse:collapse;border-block:1px solid var(--text);font-size:.875rem;font-stretch:85%;line-height:1.25}
th,td{padding:.375rem .125rem;border-bottom:1px solid var(--line);font-weight:400;text-align:center;white-space:nowrap}
th:first-child{padding-left:0;text-align:left;white-space:normal}
thead th{color:var(--muted);font-size:.8125rem;vertical-align:bottom}
thead .we{color:var(--text);font-weight:600}
td.we{background:var(--weekend)}
.group th{padding-top:1rem;font-weight:600}
.i{min-width:2.25rem;font-weight:600;border-inline:1px solid light-dark(#f3f4f5,#0e1216)}
.rank th:first-child a,.near th:first-child a{display:flex;align-items:center;min-height:2rem}
.near{width:auto;min-width:min(100%,24rem)}
.near td,.near th{padding-inline:.5rem}
.near th:first-child{padding-left:0}
@media(max-width:30rem){table{font-size:.8125rem}thead th{font-size:.75rem}.month{display:none}}
.months{width:100%;max-width:34rem}
.months td,.months th{padding-inline:.5rem}
.months th:first-child{padding-left:0}
.months thead th{white-space:normal}
.bar{width:45%}
.bar div{height:.75rem}
.note{margin-top:.5rem;color:var(--muted);font-size:.875rem}
.note+details,section+details{margin-top:2rem}
summary{display:flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:.15em;cursor:pointer}
details img{max-width:100%;height:auto}
pre{padding:.75rem;border:1px solid var(--line);font:.8125rem/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;user-select:all}
.links a{display:inline-flex;align-items:center;min-height:44px;margin-right:1.25rem}
footer{margin-top:2.5rem;padding-top:.75rem;border-top:1px solid var(--text);font-size:.875rem}
footer p{margin-bottom:.375rem}
`;
