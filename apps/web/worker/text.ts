import { type Lang, format, monthDay, weekday } from './format';

/** Egy nap a mondatokban: „szombaton (január 2.)”, „jó”, 71. */
export interface DayText {
  on: string;
  verdict: string;
  value: number;
}

/** Egy nap időjárása, kiírásra kész számokkal; `rain`: mm, `null`, ha nem lesz csapadék. */
export interface WeatherText {
  on: string;
  t: [string, string];
  rain: string | null;
  gust: string;
  sunshine: string;
  window: string | null;
}

/** A hegyek együtt egy napon: ennyi hegységből ennyi helyen lesz csapadék, erős szél. */
export interface OverviewText {
  on: string;
  t: [string, string];
  count: number;
  wet: number;
  windy: number;
}

/** Az év kiváló napjai: az évszak, amikor a napok többsége az, és a többi hónap (0: január). */
export interface SeasonText {
  high: [from: number, to: number];
  low: [from: number, to: number];
  highDays: [least: number, most: number];
  lowDays: [least: number, most: number];
}

/**
 * Hol? A mondatokba. Csak annak a hegységnek van oldala, amelyik itt szerepel; a pipeline
 * listájában (areas/mountains.csv) ugyanezeknél áll a `page` jelölés.
 */
export const WHERE: Record<string, Record<Lang, string>> = {
  aggtelek: { hu: 'az Aggteleki-karszton', en: 'in the Aggtelek Karst' },
  'alacsony-tatra': { hu: 'az Alacsony-Tátrában', en: 'in the Low Tatras' },
  bakony: { hu: 'a Bakonyban', en: 'in the Bakony' },
  'balaton-felvidek': { hu: 'a Balaton-felvidéken', en: 'in the Balaton Uplands' },
  bihar: { hu: 'a Bihar-hegységben', en: 'in the Bihor Mountains' },
  borzsony: { hu: 'a Börzsönyben', en: 'in the Börzsöny' },
  'budai-hegyseg': { hu: 'a Budai-hegységben', en: 'in the Buda Hills' },
  bukk: { hu: 'a Bükkben', en: 'in the Bükk' },
  cserhat: { hu: 'a Cserhátban', en: 'in the Cserhát' },
  gerecse: { hu: 'a Gerecsében', en: 'in the Gerecse' },
  'kis-fatra': { hu: 'a Kis-Fátrában', en: 'in the Malá Fatra' },
  'koszegi-hegyseg': { hu: 'a Kőszegi-hegységben', en: 'in the Kőszeg Mountains' },
  'magas-tatra': { hu: 'a Magas-Tátrában', en: 'in the High Tatras' },
  matra: { hu: 'a Mátrában', en: 'in the Mátra' },
  mecsek: { hu: 'a Mecsekben', en: 'in the Mecsek' },
  'nagy-fatra': { hu: 'a Nagy-Fátrában', en: 'in the Veľká Fatra' },
  orseg: { hu: 'az Őrségben', en: 'in the Őrség' },
  pilis: {
    hu: 'a Pilisben és a Visegrádi-hegységben',
    en: 'in the Pilis and Visegrád Mountains',
  },
  'rax-schneeberg': { hu: 'a Raxon és a Schneebergen', en: 'on Rax and Schneeberg' },
  'soproni-hegyseg': { hu: 'a Soproni-hegységben', en: 'in the Sopron Mountains' },
  'szlovak-paradicsom': { hu: 'a Szlovák Paradicsomban', en: 'in the Slovak Paradise' },
  vertes: { hu: 'a Vértesben', en: 'in the Vértes' },
  zemplen: { hu: 'a Zempléni-hegységben', en: 'in the Zemplén Mountains' },
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const span = ([a, b]: [string, string], one: string, two: string) => (a === b ? one : two);

/** Hónap a mondatban, raggal: „márciustól”, „szeptemberben”. */
const huMonth = (month: number, back: string, front: string) =>
  format(`2026-${String(month + 1).padStart(2, '0')}-01`, 'hu', { month: 'long' }) +
  (month < 8 ? back : front);
const huSpan = ([from, to]: [number, number]) =>
  from === to
    ? huMonth(from, 'ban', 'ben')
    : `${huMonth(from, 'tól', 'től')} ${huMonth(to, 'ig', 'ig')}`;
const enMonth = (month: number) =>
  format(`2026-${String(month + 1).padStart(2, '0')}-01`, 'en', { month: 'long' });
const enSpan = ([from, to]: [number, number]) =>
  from === to ? `in ${enMonth(from)}` : `from ${enMonth(from)} to ${enMonth(to)}`;
const counts = ([least, most]: [number, number]) =>
  least === most ? String(least) : `${least}–${most}`;

const HU_ON = ['vasárnap', 'hétfőn', 'kedden', 'szerdán', 'csütörtökön', 'pénteken', 'szombaton'];

const hu = {
  locale: 'hu_HU',
  home: 'Térkép',
  ranges: 'Hegységek',
  verdict: ['rossz', 'gyenge', 'közepes', 'jó', 'kiváló'],
  on: (date: string) => `${HU_ON[weekday(date)]} (${monthDay(date, 'hu')})`,
  onShort: (date: string) => HU_ON[weekday(date)]!,

  rangeTitle: (name: string) => `${name} időjárás: mikor érdemes túrázni?`,
  rangeHead: (name: string) => `${name} időjárás: előrejelzés túrázáshoz, 6 napra | MeteoJoy`,
  rangeDescription: (where: string, peak?: string) =>
    `Milyen idő lesz ${where}? Túrázás index, hőmérséklet, csapadék, szél és napsütés napokra ` +
    `bontva${peak ? `, fent is: ${peak}` : ''}. Naponta kétszer frissül.`,
  weekendQuestion: (where: string) => `Milyen idő lesz ${where} a hétvégén?`,
  one: (d: DayText, where: string) =>
    `${capital(d.on)} ${d.verdict} túraidő várható ${where}: a túrázás index ${d.value} a 100-ból.`,
  two: (a: DayText, b: DayText, where: string) =>
    (a.verdict === b.verdict
      ? `${capital(a.on)} és ${b.on} is ${a.verdict} `
      : `${capital(a.on)} ${a.verdict}, ${b.on} ${b.verdict} `) +
    `túraidő várható ${where}: a túrázás index ${a.value}, illetve ${b.value} a 100-ból.`,
  arrives: (date: string, when: string | null) =>
    `A ${format(date, 'hu', { weekday: 'long' })}i előrejelzés ` +
    `${when ? HU_ON[weekday(when)] : 'ma'} érkezik.`,
  best: (d: DayText) =>
    `A következő napok közül ${d.on} lesz a legjobb az idő: az index ${d.value}.`,
  weather: (d: WeatherText) =>
    `${capital(d.on)} ${span(d.t, `${d.t[0]} °C körüli`, `${d.t[0]} és ${d.t[1]} °C közötti`)} ` +
    `hőmérséklet, ${d.rain ? `${d.rain} mm csapadék, ` : ''}legfeljebb ${d.gust} km/h-s ` +
    `széllökés és ${d.sunshine === '0' ? 'szinte semmi' : `kb. ${d.sunshine} óra`} napsütés ` +
    `várható${d.rain ? '' : ', csapadék nélkül'}.` +
    (d.window ? ` A legjobb idősáv ${d.window} óra.` : ''),
  limiting: {
    cold: 'A legtöbb pontot az alacsony hőérzet viszi el.',
    heat: 'A legtöbb pontot a magas hőérzet viszi el.',
    precipitation: 'A legtöbb pontot a csapadék viszi el.',
    gust: 'A legtöbb pontot a szél viszi el.',
    cloud: 'A legtöbb pontot a felhős ég viszi el.',
    cutoff: 'Kizáró ok húzza le az indexet: viharos széllökés, zivatar esélye vagy ónos eső.',
  } as Record<string, string>,

  days: (n: number) => (n > 1 ? `A következő ${n} nap` : 'Ma'),
  day: 'Nap',
  index: 'Túrázás index',
  tMax: 'Legmelegebb, °C',
  tMin: 'Leghidegebb, °C',
  precip: 'Csapadék, mm',
  gust: 'Széllökés, km/h',
  wind: 'Szél, km/h',
  sunshine: 'Napsütés, óra',
  window: 'Legjobb idősáv',
  share: 'Megbízhatóság, %',
  summit: (name: string, metres: string) => `Fent: ${name}, ${metres} m`,
  note:
    'Az index 0-tól (rossz) 100-ig (ideális) mutatja, mennyire kellemes az idő a túrázáshoz, és ' +
    'a hegység kedvezőbb részére jellemző. A többi szám a világos órákra vonatkozik; a hőmérséklet, ' +
    'a csapadék, a széllökés és a napsütés a hegység középértéke. Az idősáv közép-európai idő.',

  nearby: 'Hol lesz jobb idő a közelben?',
  nearbyNone: (km: number) => `${km} km-en belül nincs jobb hely a listánkon.`,
  distance: 'Távolság',
  monthsQuestion: (where: string) => `Mikor a legjobb túrázni ${where}?`,
  season: (s: SeasonText, where: string) =>
    `Az elmúlt évben ${huSpan(s.high)} a napok többségén kiváló túraidő volt ${where}: ` +
    `havonta ${counts(s.highDays)} napon. ${capital(huSpan(s.low))} havonta ` +
    `${counts(s.lowDays)} ilyen nap akadt.`,
  bestMonth: ([best, most]: [number, number], [worst, least]: [number, number], where: string) =>
    `Az elmúlt évben ${huMonth(best, 'ban', 'ben')} volt a legtöbb kiváló túranap ${where}: ` +
    `${most}. A legkevesebb ${huMonth(worst, 'ban', 'ben')} volt: ${least}.`,
  month: 'Hónap',
  excellentDays: 'Kiváló nap',
  goodDays: 'Legalább jó',
  monthsNote:
    'Kiváló az a nap, amelynek az indexe legalább 80, jó, amelyiké legalább 60. Az időről szól, a ' +
    'hóról és a sárról nem, és a hegység kedvezőbb részére jellemző: a csúcsokon rosszabb lehet.',
  monthsSource: (first: string, last: string) =>
    `Rövid távú előrejelzésekből, kb. 28 km-es rácson: ${first} – ${last} Egyetlen év, a következő ` +
    'más lehet. 61 német állomás méréseihez képest a kiváló napok havi száma átlagosan 1,6 ' +
    'nappal tért el.',
  scale: 'Túrázás index: 0 rossz, 100 ideális',
  pictureTitle: (where: string) => `Túraidő ${where}`,
  embed: 'Tedd ki a saját honlapodra',
  embedAlt: 'A beilleszthető kép',
  embedText:
    'Ez a kép ingyen kitehető bármelyik honlapra, és naponta kétszer magától frissül. Másold be ' +
    'ezt a kódot az oldal HTML-jébe (WordPressben: „Egyéni HTML” blokk):',
  embedNote:
    'Kérjük, változatlanul hagyd: a képen lévő jelölést jogszabály írja elő. Szkriptet nem tölt ' +
    'be, sütit nem használ.',
  calendarName: (name: string) => `${name} túraidő`,
  calendar: 'Tedd be a naptáradba',
  calendarText: (name: string) =>
    `Iratkozz fel, és hat napra előre ott lesz a naptáradban a túrázás index: „${name} 86 · ` +
    'kiváló”. Magától frissül, a Google Naptárban általában 12–24 óra késéssel.',
  calendarApp: 'Apple Naptár vagy Outlook',
  calendarGoogle: 'Google Naptár',
  calendarUrl:
    'Ha a linkek nem működnek, ezt a címet add meg a naptárprogramodban. A Google Naptárban: ' +
    'Egyéb naptárak → URL-címmel; ezt számítógépen kell megtenni, utána a telefonodon is látszik.',
  all: 'Minden hegység rangsora',
  map: 'Óráról órára, a térképen',
  learn: 'Tudástár: miért ilyen az idő?',

  near: (name: string) => `${name} közelében`,
  sharedTitle: 'Hol lesz jó idő túrázni?',
  sharedDescription:
    'Mennyire lesz jó az idő a túrázáshoz? A térkép óráról órára, 0-tól 100-ig pontozza.',
  shareImage: '/share-hu.png',

  hubTitle: 'Hol lesz jó idő a hétvégén?',
  hubHead: (n: number) => `Hol lesz jó idő a hétvégén? Túraidő ${n} hegységben | MeteoJoy`,
  hubDescription: (n: number) =>
    `Milyen idő lesz a hétvégén a hegyekben? ${n} hegység rangsora Magyarországon és a környékén, ` +
    '0-tól 100-ig pontozva. Naponta kétszer frissül.',
  hubGood: (d: DayText, where: string) =>
    `A legjobb túraidő a hétvégén ${where} várható, ${d.on}: a túrázás index ${d.value} a 100-ból.`,
  hubPoor: (d: DayText, where: string) =>
    `Igazán jó túraidő a hétvégén sehol sem ígérkezik. A legkevésbé rossz hely ${where} lesz, ` +
    `${d.on}: a túrázás index ${d.value} a 100-ból.`,
  hubNext: (d: DayText, where: string) =>
    `A következő napokban ${where} lesz a legjobb a túraidő, ${d.on}: a túrázás index ` +
    `${d.value} a 100-ból.`,
  hubWeather: (d: OverviewText) =>
    `${capital(d.on)} a hegyekben ` +
    `${span(d.t, `${d.t[0]} °C körül`, `${d.t[0]} és ${d.t[1]} °C között`)} alakul a ` +
    'hőmérséklet. ' +
    (d.wet
      ? `${d.count} hegységből ${d.wet} helyen várható legalább 1 mm csapadék`
      : 'Számottevő csapadék sehol sem várható') +
    (d.windy ? `, ${d.windy} helyen pedig legalább 60 km/h-s széllökés.` : '.'),
  hubTable: 'Túrázás index hegységenként',
  hubNote:
    'Az index 0-tól (rossz) 100-ig (ideális) mutatja, mennyire kellemes az idő a túrázáshoz: ' +
    'hőérzet, csapadék, széllökés és felhőzet együtt. Elöl a hétvégére legjobb hegység.',
  range: 'Hegység',

  notice: 'Modellekből számolt tájékoztató érték. Nem hiteles adat, nem veszélyjelzés.',
  source: 'Adat: ECMWF és DWD open data (CC BY 4.0), átszámolva.',
  osm: 'A csúcsok helye és magassága: © OpenStreetMap contributors (ODbL).',
  updated: 'Frissítve:',
  method: 'Hogyan számoljuk?',
  terms: 'Feltételek és adatforrások',
  privacy: 'Adatkezelés',
  unavailableTitle: 'Az előrejelzés most nem érhető el',
  unavailable: 'Próbáld újra néhány perc múlva.',
};

export type Text = typeof hu;

const enSun = (hours: string) =>
  hours === '0' ? 'hardly any' : hours === '1' ? 'about an hour of' : `about ${hours} hours of`;

const en: Text = {
  locale: 'en_GB',
  home: 'Map',
  ranges: 'Mountain ranges',
  verdict: ['bad', 'poor', 'fair', 'good', 'excellent'],
  on: (date) => `on ${format(date, 'en', { weekday: 'long' })} (${monthDay(date, 'en')})`,
  onShort: (date) => `on ${format(date, 'en', { weekday: 'long' })}`,

  rangeTitle: (name) => `${name} weather: when is it good for hiking?`,
  rangeHead: (name) => `${name} weather: 6-day hiking forecast | MeteoJoy`,
  rangeDescription: (where, peak) =>
    `What will the weather be like ${where}? Hiking index, temperature, precipitation, wind and ` +
    `sunshine day by day${peak ? `, also on the summit: ${peak}` : ''}. Updated twice a day.`,
  weekendQuestion: (where) => `What will the weather be like ${where} this weekend?`,
  one: (d, where) =>
    `The weather ${where} looks ${d.verdict} for hiking ${d.on}: the hiking index is ${d.value} ` +
    'out of 100.',
  two: (a, b, where) =>
    (a.verdict === b.verdict
      ? `The weather ${where} looks ${a.verdict} for hiking both ${a.on} and ${b.on}: `
      : `The weather ${where} looks ${a.verdict} for hiking ${a.on} and ${b.verdict} ${b.on}: `) +
    `the hiking index is ${a.value} and ${b.value} out of 100.`,
  arrives: (date, when) =>
    `The forecast for ${format(date, 'en', { weekday: 'long' })} arrives ` +
    `${when ? `on ${format(when, 'en', { weekday: 'long' })}` : 'today'}.`,
  best: (d) => `Of the coming days, the weather will be best ${d.on}, with an index of ${d.value}.`,
  weather: (d) =>
    `Expect ${span(d.t, `about ${d.t[0]} °C`, `${d.t[0]} to ${d.t[1]} °C`)}, ` +
    `${d.rain ? `${d.rain} mm of` : 'no'} precipitation, gusts up to ${d.gust} km/h and ` +
    `${enSun(d.sunshine)} sunshine ${d.on}.` +
    (d.window ? ` The best time is ${d.window} h.` : ''),
  limiting: {
    cold: 'The low feels-like temperature takes the most points.',
    heat: 'The high feels-like temperature takes the most points.',
    precipitation: 'Precipitation takes the most points.',
    gust: 'The wind takes the most points.',
    cloud: 'The cloudy sky takes the most points.',
    cutoff:
      'A severe condition pulls the index down: gale-force gusts, a chance of thunder or ' +
      'freezing rain.',
  },

  days: (n) => (n > 1 ? `The next ${n} days` : 'Today'),
  day: 'Day',
  index: 'Hiking index',
  tMax: 'Warmest, °C',
  tMin: 'Coldest, °C',
  precip: 'Rain or snow, mm',
  gust: 'Gusts, km/h',
  wind: 'Wind, km/h',
  sunshine: 'Sunshine, hours',
  window: 'Best time',
  share: 'Predictability, %',
  summit: (name, metres) => `On top: ${name}, ${metres} m`,
  note:
    'The index shows from 0 (bad) to 100 (ideal) how pleasant the weather is for hiking, and ' +
    'stands for the better part of the range. The other values are for the daylight hours; ' +
    'temperature, precipitation, gusts and sunshine are the median of the range. Times are ' +
    'Central European.',

  nearby: 'Where is it better nearby?',
  nearbyNone: (km) => `No range on our list is better within ${km} km.`,
  distance: 'Distance',
  monthsQuestion: (where) => `When is the best time to hike ${where}?`,
  season: (s, where) =>
    `In the past year, most days ${enSpan(s.high)} had excellent hiking weather ${where}: ` +
    `${counts(s.highDays)} a month. ${capital(enSpan(s.low))} there were ${counts(s.lowDays)} ` +
    'such days a month.',
  bestMonth: ([best, most], [worst, least], where) =>
    `In the past year, ${enMonth(best)} had the most excellent hiking days ${where}: ${most}. ` +
    `${enMonth(worst)} had the fewest: ${least}.`,
  month: 'Month',
  excellentDays: 'Excellent days',
  goodDays: 'At least good',
  monthsNote:
    'A day is excellent with an index of at least 80 and good with at least 60. This is about the ' +
    'weather, not about snow or mud on the trail, and stands for the better part of the range: it ' +
    'can be worse on the summits.',
  monthsSource: (first, last) =>
    `From short-range forecasts on a grid of about 28 km: ${first} – ${last}. A single year; the ` +
    'next one may be different. Compared with the measurements of 61 German stations, the monthly ' +
    'number of excellent days was off by 1.6 days on average.',
  scale: 'Hiking index: 0 bad, 100 ideal',
  pictureTitle: (where) => `Hiking weather ${where}`,
  embed: 'Put this on your own website',
  embedAlt: 'The image to embed',
  embedText:
    'This image is free to use on any website, and it updates itself twice a day. Copy this code ' +
    'into the HTML of your page (in WordPress: a “Custom HTML” block):',
  embedNote:
    'Please leave it unchanged: the notice in the image is required by law. It loads no script and ' +
    'uses no cookies.',
  calendarName: (name) => `${name} hiking weather`,
  calendar: 'Add it to your calendar',
  calendarText: (name) =>
    `Subscribe and see the hiking index in your calendar for the next six days: “${name} 86 · ` +
    'excellent”. It updates itself, in Google Calendar usually 12–24 hours late.',
  calendarApp: 'Apple Calendar or Outlook',
  calendarGoogle: 'Google Calendar',
  calendarUrl:
    'If the links do not work, enter this address in your calendar app. In Google Calendar: ' +
    'Other calendars → From URL; do this on a computer, and it will show on your phone too.',
  all: 'All ranges, ranked',
  map: 'Hour by hour, on the map',
  learn: 'Weather explained',

  near: (name) => `Near ${name}`,
  sharedTitle: 'Where will the weather be good for hiking?',
  sharedDescription:
    'How good will the weather be for hiking? The map scores it hour by hour, from 0 to 100.',
  shareImage: '/share.png',

  hubTitle: 'Where will the weather be good this weekend?',
  hubHead: (n) => `Where will the weather be good this weekend? ${n} mountain ranges | MeteoJoy`,
  hubDescription: (n) =>
    `Weekend hiking weather in ${n} mountain ranges in and around Hungary, ranked and scored ` +
    'from 0 to 100. Updated twice a day.',
  hubGood: (d, where) =>
    `The best hiking weather of the weekend is expected ${where} ${d.on}: the hiking index is ` +
    `${d.value} out of 100.`,
  hubPoor: (d, where) =>
    'No range promises really good hiking weather this weekend. The least bad place is ' +
    `${where} ${d.on}: the hiking index is ${d.value} out of 100.`,
  hubNext: (d, where) =>
    `Of the coming days, the best hiking weather is expected ${where} ${d.on}: the hiking index ` +
    `is ${d.value} out of 100.`,
  hubWeather: (d) =>
    `Expect ${span(d.t, `about ${d.t[0]} °C`, `${d.t[0]} to ${d.t[1]} °C`)} in the mountains ` +
    `${d.on}. ` +
    (d.wet
      ? `Of ${d.count} ranges, ${d.wet} can expect at least 1 mm of precipitation`
      : 'No significant precipitation is expected') +
    (d.windy ? `, and ${d.windy} gusts of at least 60 km/h.` : '.'),
  hubTable: 'Hiking index by range',
  hubNote:
    'The index shows from 0 (bad) to 100 (ideal) how pleasant the weather is for hiking: ' +
    'feels-like temperature, precipitation, gusts and cloud cover together. The best range for ' +
    'the weekend comes first.',
  range: 'Range',

  notice:
    'Computed from weather models, for information only. Not certified data, not a weather warning.',
  source: 'Data: ECMWF and DWD open data (CC BY 4.0), recalculated.',
  osm: 'Location and height of the summits: © OpenStreetMap contributors (ODbL).',
  updated: 'Updated:',
  method: 'How we calculate it',
  terms: 'Terms and data sources',
  privacy: 'Privacy',
  unavailableTitle: 'The forecast is not available right now',
  unavailable: 'Please try again in a few minutes.',
};

export const TEXT: Record<Lang, Text> = { hu, en };
