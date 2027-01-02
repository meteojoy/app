import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { MountainIndex, MountainMonths } from '@meteojoy/contracts';
import { expect, test } from '@playwright/test';
import worker from '../worker';
import { INNSBRUCK, LIENZ, MARKED as FOEHN_HOUR, PATSCHERKOFEL } from '../worker/foehn';
import { FREEZING_LEVELS } from '../worker/freezing-rain';
import { GYONGYOS, KEKESTETO, MARKED } from '../worker/inversion';
import { ARTICLES, PUBLISHED } from '../worker/learn';
import { FIRST_HOUR, NEUSTADT, RAX } from '../worker/mountain-weather';
import { CHANGED } from '../worker/method';
import {
  type Data,
  feed,
  isLearn,
  learnPage,
  methodPage,
  page as render,
  picture,
  sitemap,
} from '../worker/pages';
import { WHERE } from '../worker/text';

/**
 * A hegységek oldalai (`worker/`). A `mountains.json` a pipeline kimenete a 2026-12-22-i, keddi
 * futásból (ónos eső nélkül számolva): szombat (26.) és vasárnap (27.) is benne van.
 */
const FILE = JSON.parse(readFileSync(join(__dirname, 'mountains.json'), 'utf8')) as MountainIndex;
/** Az elmúlt év jó és kiváló napjai, szintén a pipeline kimenete (2026. január 1. – december 27.). */
const MONTHS = JSON.parse(
  readFileSync(join(__dirname, 'mountain-months.json'), 'utf8'),
) as MountainMonths;
const PUBLIC = join(__dirname, '../public');
const ORIGIN = 'https://meteojoy.com';
const TUESDAY = '2026-12-22T10:00:00Z';

const data = (index = FILE): Data => ({
  index,
  updated: '2026-12-22T11:20:00Z',
  months: MONTHS,
});
const html = (id: string | undefined, now = TUESDAY, index = FILE, lang: 'hu' | 'en' = 'hu') =>
  render({ lang, id }, data(index), Date.parse(now))!;
/** A `main` szövege, ahogy egy szkript nélküli olvasó látja. */
const text = (page: string) =>
  /<main>(.*)<\/main>/s
    .exec(page)![1]!
    .replace(/<br>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
/** A fájl más napokkal: a hétvége helyzete a futáshoz képest. */
const shifted = (first: string): MountainIndex => ({
  ...FILE,
  days: FILE.days.map((_, i) =>
    new Date(Date.parse(first) + i * 86_400_000).toISOString().slice(0, 10),
  ),
});

test.describe('the text', () => {
  test('the fixture follows the contract and every range has its phrase', () => {
    expect(MountainIndex.parse(FILE)).toEqual(FILE);
    expect(MountainMonths.parse(MONTHS)).toEqual(MONTHS);
    expect(Object.keys(WHERE).sort()).toEqual(Object.keys(FILE.mountains).sort());
  });

  test('a range without a phrase has no page and is nowhere on the others', () => {
    const file = structuredClone(FILE);
    file.mountains['dolomitok'] = { ...file.mountains['bakony']!, index: Array(6).fill(100) };
    const now = Date.parse(TUESDAY);
    expect(html(undefined, TUESDAY, file)).toBe(html(undefined));
    expect(sitemap(data(file), now)).toBe(sitemap(data(), now));
    for (const make of [render, feed, picture])
      expect(make({ lang: 'hu', id: 'dolomitok' }, data(file), now)).toBeNull();
  });

  test('the first sentence answers the weekend question with the numbers of the file', () => {
    const [saturday, sunday] = FILE.mountains['bakony']!.index.slice(4);
    expect([saturday, sunday]).toEqual([90, 57]);
    const page = html('bakony');
    expect(page).toContain('<h1>Bakony időjárás: mikor érdemes túrázni?</h1>');
    expect(text(page)).toContain(
      'Szombaton (december 26.) kiváló, vasárnap (december 27.) közepes túraidő várható a ' +
        'Bakonyban: a túrázás index 90, illetve 57 a 100-ból.',
    );
    expect(text(page)).toContain('Vasárnap 3 és 7 °C közötti hőmérséklet, 0,2 mm csapadék');
    expect(text(html('bakony', TUESDAY, FILE, 'en'))).toContain(
      'The weather in the Bakony looks excellent for hiking on Saturday (December 26) and fair ' +
        'on Sunday (December 27): the hiking index is 90 and 57 out of 100.',
    );
  });

  test('on Monday it says when the forecast of Sunday arrives', () => {
    const monday = text(html('bakony', '2026-12-21T12:00:00Z', shifted('2026-12-21')));
    expect(monday).toContain('Szombaton (december 26.) közepes túraidő várható a Bakonyban');
    expect(monday).toContain('A vasárnapi előrejelzés kedden érkezik.');
    // hétfő reggel még a vasárnapi futás van kint: egyik nap sincs meg
    const early = text(html('bakony', '2026-12-21T05:00:00Z', shifted('2026-12-20')));
    expect(early).toContain(
      'A szombati előrejelzés ma érkezik. A vasárnapi előrejelzés kedden érkezik.',
    );
    expect(text(html(undefined, '2026-12-21T05:00:00Z', shifted('2026-12-20')))).toContain(
      'A következő napokban',
    );
  });

  test('on Sunday the weekend is the day itself, and past days are gone', () => {
    const page = html('bakony', '2026-12-27T09:00:00Z');
    expect(text(page)).toContain('Vasárnap (december 27.) közepes túraidő várható');
    expect(text(page)).not.toContain('Szombaton');
    expect(page.match(/<th scope="col"/g)).toHaveLength(1 + 1 + 3 + 3); // nap + a közeli + a havi táblázat
    expect(() => html('bakony', '2026-12-28T09:00:00Z')).toThrow('is over');
  });

  test('the ranking starts with the best range of the weekend, or says that none is good', () => {
    const order = [...html(undefined).matchAll(/row"><a href="\/hu\/([a-z-]+)"/g)].map((m) => m[1]);
    expect(order.slice(0, 3)).toEqual(['matra', 'borzsony', 'aggtelek']);
    expect(new Set(order)).toEqual(new Set(Object.keys(FILE.mountains)));
    const poor = structuredClone(FILE);
    for (const range of Object.values(poor.mountains)) range.index.fill(40);
    expect(text(html(undefined, TUESDAY, poor))).toContain('sehol sem ígérkezik');
  });

  test('a run without the weather and the summit still gives the index', () => {
    const bare = structuredClone(FILE);
    for (const range of Object.values(bare.mountains)) {
      delete range.weather;
      delete range.peak;
      range.predictability = [95, 90, null, null, null, null];
    }
    const page = text(html('bakony', TUESDAY, bare));
    expect(page).toContain('a túrázás index 90, illetve 57');
    expect(page).toContain('Megbízhatóság, %9590–');
    expect(page).not.toContain('°C');
    expect(html('bakony', TUESDAY, bare)).not.toContain('OpenStreetMap');
    expect(text(html(undefined, TUESDAY, bare))).toContain('93 a 100-ból');
  });

  test('the past year is a season, not a single best month', () => {
    const bakony = text(html('bakony'));
    expect(bakony).toContain('Mikor a legjobb túrázni a Bakonyban?');
    expect(bakony).toContain(
      'Az elmúlt évben márciustól októberig a napok többségén kiváló túraidő volt a Bakonyban: ' +
        'havonta 21–30 napon. Novembertől februárig havonta 2–10 ilyen nap akadt.',
    );
    expect(bakony).toContain('2026. január 1. – 2026. december 27. Egyetlen év');
    expect(text(html('bakony', TUESDAY, FILE, 'en'))).toContain(
      'most days from March to October had excellent hiking weather in the Bakony: 21–30 a month. ' +
        'From November to February there were 2–10 such days a month.',
    );
    const table = html('bakony').split('<table class="months">')[1]!;
    const rows = [...table.matchAll(/<th scope="row">([^<]+)<\/th><td>(\d+)<\/td><td>(\d+)/g)];
    expect(rows.map((r) => Number(r[2]))).toEqual(MONTHS.mountains['bakony']!.excellent);
    expect(rows.map((r) => Number(r[3]))).toEqual(MONTHS.mountains['bakony']!.good);
    expect([rows[0]![1], rows[11]![1]]).toEqual(['január', 'december']);
  });

  test('a broken season names the best and the worst month', () => {
    const year = structuredClone(MONTHS);
    year.mountains['bakony']!.excellent = [2, 6, 21, 3, 27, 27, 28, 26, 30, 26, 10, 1];
    const page = render(
      { lang: 'hu', id: 'bakony' },
      { ...data(), months: year },
      Date.parse(TUESDAY),
    )!;
    expect(text(page)).toContain(
      'Az elmúlt évben szeptemberben volt a legtöbb kiváló túranap a Bakonyban: 30. A legkevesebb ' +
        'decemberben volt: 1.',
    );
  });

  test('a range that the coarse grid does not suit, and a missing file, leave the part out', () => {
    expect(MONTHS.mountains['magas-tatra']).toBeUndefined();
    expect(html('magas-tatra')).not.toContain('Mikor a legjobb');
    const { months: _, ...without } = data();
    const page = render({ lang: 'hu', id: 'bakony' }, without, Date.parse(TUESDAY))!;
    expect(page).not.toContain('Mikor a legjobb');
    expect(text(page)).toContain('a túrázás index 90, illetve 57');
  });

  test('the picture has the numbers of the file, the notice and the source', () => {
    const draw = (id?: string, now = TUESDAY) =>
      picture({ lang: 'hu', id, svg: true }, data(), Date.parse(now))!;
    const numbers = (svg: string) =>
      [...svg.matchAll(/class="v"[^>]*>(\d+|–)</g)].map((m) =>
        m[1] === '–' ? null : Number(m[1]),
      );
    const bakony = draw('bakony');
    expect(bakony).toContain('Túraidő a Bakonyban');
    expect(numbers(bakony)).toEqual(FILE.mountains['bakony']!.index);
    for (const required of [
      'Nem hiteles adat, nem veszélyjelzés.',
      'ECMWF',
      'CC BY 4.0',
      'Frissítve: 2026',
    ])
      expect(bakony).toContain(required);
    // vasárnap a mai nappal kezdődik, az elmúlt napok nélkül
    expect(numbers(draw('bakony', '2026-12-27T09:00:00Z'))).toEqual(
      FILE.mountains['bakony']!.index.slice(FILE.days.indexOf('2026-12-27')),
    );
    // a rangsoré ugyanaz az öt, ugyanabban a sorrendben, mint az oldalon
    const names = [...draw().matchAll(/px">([^<]+)<\/text><rect/g)].map((m) => m[1]);
    const ranking = [...html(undefined).matchAll(/<th scope="row"><a[^>]*>([^<]+)</g)];
    expect(names).toEqual(ranking.slice(0, 5).map((m) => m[1]));
    expect(
      picture({ lang: 'hu', id: 'nowhere', svg: true }, data(), Date.parse(TUESDAY)),
    ).toBeNull();
  });

  test('the code to copy names the brand only, and has the size of the picture', () => {
    for (const [id, page, image] of [
      ['bakony', '/hu/bakony', '/hu/bakony.svg'],
      [undefined, '/hu/', '/hu/top5.svg'],
    ] as const) {
      const code = /<pre>(&#60;a.*)<\/pre>/
        .exec(html(id))![1]!
        .replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c)));
      const svg = picture({ lang: 'hu', id, svg: true }, data(), Date.parse(TUESDAY))!;
      const size = / (width="\d+" height="\d+") /.exec(svg)![1];
      expect(code).toBe(
        `<a href="${ORIGIN}${page}"><img src="${ORIGIN}${image}" alt="MeteoJoy" ${size} ` +
          'style="max-width:100%;height:auto"></a>',
      );
    }
  });

  test('the languages point to each other, and only data is in a script element', () => {
    const page = html('bakony');
    expect(page).toContain(`<link rel="canonical" href="${ORIGIN}/hu/bakony">`);
    for (const [lang, path] of [
      ['hu', 'hu'],
      ['en', 'en'],
      ['x-default', 'en'],
    ])
      expect(page).toContain(`hreflang="${lang}" href="${ORIGIN}/${path}/bakony">`);
    const scripts = [...page.matchAll(/<script([^>]*)>(.*?)<\/script>/gs)];
    expect(scripts.map((s) => s[1])).toEqual([' type="application/ld+json"']);
    expect(JSON.parse(scripts[0]![2]!)['@graph'][1].itemListElement).toHaveLength(3);
    // a napi számok elavulnának a találati listán
    expect(/<meta name="description" content="([^"]*)"/.exec(page)![1]).not.toMatch(/\d/);
  });

  test('the sitemap lists every page in both languages with the time of the run', () => {
    const urlsAt = (now: string) => [
      ...sitemap(data(), Date.parse(now)).matchAll(/<loc>(.*?)<\/loc><lastmod>(.*?)<\/lastmod>/g),
    ];
    const urls = urlsAt(TUESDAY);
    expect(urls).toHaveLength(2 * (Object.keys(FILE.mountains).length + 2));
    // a tudásbázis csak a megjelenésétől
    const learn = urlsAt(PUBLISHED).filter((u) => u[2] === PUBLISHED);
    expect(learn.map((u) => u[1])).toEqual(
      [
        '/hu/tudastar',
        '/en/learn',
        '/hu/tudastar/inverzio',
        '/en/learn/temperature-inversion',
        '/hu/tudastar/onos-eso',
        '/en/learn/freezing-rain',
        '/hu/tudastar/fon-es-bora',
        '/en/learn/foehn-and-bora',
        '/hu/tudastar/eso-es-szel-a-hegyen',
        '/en/learn/mountain-rain-and-wind',
      ].map((path) => ORIGIN + path),
    );
    expect(urls.map((u) => u[1])).toContain(`${ORIGIN}/hu/bakony`);
    // a módszer oldala nem a futással változik
    const method = [`${ORIGIN}/hu/modszer`, `${ORIGIN}/en/method`];
    for (const [, url, changed] of urls)
      expect(changed, url).toBe(method.includes(url!) ? CHANGED : data().updated);
    expect(urls.map((u) => u[1])).toEqual(expect.arrayContaining(method));
  });

  test('the method page gives the measured errors, the same in both languages', () => {
    const rows = (lang: 'hu' | 'en') =>
      [...methodPage(lang).matchAll(/<th scope="row">.*?<\/tr>/gs)].map((row) =>
        [...row[0].matchAll(/<td>(.*?)<\/td>/g)].map((cell) => cell[1]!.replace(',', '.')),
      );
    expect(rows('hu')).toEqual([
      ['8.3', '11.0', '3.9', '4.9'],
      ['12.2', '16.8', '5.1', '6.8'],
      ['11.5', '11.5', '5.3', '5.3'],
      ['67', '56', '91', '84'],
    ]);
    expect(rows('en')).toEqual(rows('hu'));
    expect(text(methodPage('hu'))).toContain('átlagosan 8 ponttal tért el ősszel');
    expect(methodPage('hu')).toContain('Nem hiteles adat');
    // a modell az ónos időszakok többségét nem jelzi előre
    expect(text(methodPage('hu'))).toContain(
      'Az ónos esőt viszont a modell sokszor nem látja előre',
    );
    expect(text(methodPage('en'))).toContain('the model often misses freezing rain');
    expect(methodPage('hu')).toContain(`hreflang="en" href="${ORIGIN}/en/method">`);
    expect(methodPage('en')).toContain(`hreflang="hu" href="${ORIGIN}/hu/modszer">`);
    expect(html('bakony')).toContain('href="/hu/modszer"');
  });
});

test.describe('the knowledge base', () => {
  const article = (lang: 'hu' | 'en', id?: string) => learnPage({ lang, id });

  test('the article about inversions has the numbers of the measurements', () => {
    // dec. 1. 0 órától dec. 5. 0 óráig
    expect([KEKESTETO.length, GYONGYOS.length]).toEqual([97, 97]);
    const warmer = KEKESTETO.map((t, i) => (t > GYONGYOS[i]! ? '1' : '0')).join('');
    expect(Math.max(...warmer.split('0').map((run) => run.length))).toBe(64);
    expect([KEKESTETO[MARKED], GYONGYOS[MARKED]]).toEqual([1.6, -5]);
    expect(text(article('hu', 'inversion'))).toContain('64 órán keresztül');
    expect(text(article('en', 'inversion'))).toContain('64 hours in a row');
  });

  test('the layers of the freezing rain chart are where the balloon crossed zero', () => {
    expect(FREEZING_LEVELS).toEqual([173, 499, 2624]);
    const page = article('hu', 'freezing-rain');
    expect(text(page)).toContain('220 méterrel feljebb már +3,0');
    // az index az ónos időszakok többségét nem jelzi előre
    expect(text(page)).toContain('az ónos esőt sokszor nem látja előre');
  });

  test('the foehn is as warm as air sinking from the summit has to be', () => {
    // 2026. december 18. 0 órától 19. 6 óráig
    expect([INNSBRUCK.length, LIENZ.length]).toEqual([31, 31]);
    expect([INNSBRUCK[FOEHN_HOUR], LIENZ[FOEHN_HOUR]]).toEqual([14.1, 2.6]);
    expect(Math.abs(PATSCHERKOFEL + (2251 - 578) * 0.0098 - INNSBRUCK[FOEHN_HOUR]!)).toBeLessThan(
      1,
    );
    expect(text(article('hu', 'foehn'))).toContain('valóban ennyit mértek');
  });

  test('the summit is windiest at night, the plain in the afternoon', () => {
    // déltől délig
    expect([RAX.length, NEUSTADT.length]).toEqual([25, 25]);
    const at = (values: number[], best: number) => (FIRST_HOUR + values.indexOf(best)) % 24;
    expect([at(RAX, Math.max(...RAX)), at(RAX, Math.min(...RAX))]).toEqual([0, 13]);
    expect([at(NEUSTADT, Math.max(...NEUSTADT)), at(NEUSTADT, Math.min(...NEUSTADT))]).toEqual([
      17, 7,
    ]);
    const windier = NEUSTADT.flatMap((v, i) => (v > RAX[i]! ? [(FIRST_HOUR + i) % 24] : []));
    expect([...new Set(windier)].sort((a, b) => a - b)).toEqual([
      10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
    ]);
    expect(text(article('hu', 'mountain-weather'))).toContain('Délelőtt tíztől este hétig');
    expect(text(article('en', 'mountain-weather'))).toContain('From 10:00 to 19:00');
  });

  test('both languages of an article have the same numbers, its sources and the notice', () => {
    for (const [id, { path }] of Object.entries(ARTICLES)) {
      const numbers = (lang: 'hu' | 'en') =>
        [...text(article(lang, id)).matchAll(/\d+[.,]\d(?!\d\d)/g)]
          .map(([n]) => n.replace(',', '.'))
          .sort();
      expect(numbers('hu').length, id).toBeGreaterThan(5);
      expect(numbers('hu'), id).toEqual(numbers('en'));
      const page = article('hu', id);
      expect(page).toContain('Nem hiteles adat, nem veszélyjelzés.');
      expect(page).toContain('Mérések: HungaroMet');
      expect(page).not.toContain('Modellekből számolt');
      expect(page).toContain(`hreflang="en" href="${ORIGIN}/en/${path.en}">`);
    }
  });

  test('the index page lists every article', () => {
    expect([isLearn('inversion'), isLearn('constructor')]).toEqual([true, false]);
    for (const lang of ['hu', 'en'] as const)
      for (const { path, [lang]: a } of Object.values(ARTICLES))
        expect(article(lang)).toContain(`<h2><a href="/${lang}/${path[lang]}">${a.name}</a></h2>`);
  });

  test('is linked from the mountain pages only after it is out', () => {
    const link = 'href="/hu/tudastar"';
    const later = shifted('2027-01-03');
    for (const id of [undefined, 'bakony']) {
      expect(html(id, '2027-01-03T10:59:59Z', later)).not.toContain(link);
      expect(html(id, PUBLISHED, later)).toContain(link);
    }
  });
});

test.describe('the calendar', () => {
  /** Az események mezői, ahogy egy naptárprogram olvassa: összefűzött sorok, visszaalakított jelek. */
  const events = (id: string, now = TUESDAY, index = FILE, lang: 'hu' | 'en' = 'hu') => {
    const ics = feed({ lang, id, ics: true }, data(index), Date.parse(now))!;
    const lines = ics.split('\r\n');
    expect(lines.pop()).toBe('');
    expect(ics.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    for (const line of lines) expect(Buffer.byteLength(line), line).toBeLessThanOrEqual(75);
    const unfolded = lines.join('\r\n').replaceAll('\r\n ', '');
    expect(unfolded).not.toContain('\ufffd');
    return unfolded
      .split('BEGIN:VEVENT')
      .slice(1)
      .map((event) =>
        Object.fromEntries(
          [...event.matchAll(/^([A-Z-]+)[^:\r\n]*:(.*)$/gm)].map(([, key, value]) => [
            key!,
            value!.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)),
          ]),
        ),
      );
  };

  test('has one all-day event for each day, with the index and the verdict in its title', () => {
    const days = events('bakony');
    expect(days.map((d) => d['SUMMARY']!.split(' · ')[0])).toEqual(
      FILE.mountains['bakony']!.index.map((value) => `Bakony ${value}`),
    );
    expect(days[4]).toMatchObject({
      UID: '2026-12-26-bakony-hu@meteojoy.com',
      DTSTART: '20261226',
      DTEND: '20261227',
      DTSTAMP: '20261222T112000Z',
      SUMMARY: 'Bakony 90 · kiváló',
      URL: `${ORIGIN}/hu/bakony`,
    });
    expect(days[5]!['DESCRIPTION']).toContain('0,2 mm csapadék');
    expect(events('bakony', TUESDAY, FILE, 'en')[4]!['SUMMARY']).toBe('Bakony 90 · excellent');
  });

  test('every event carries the notice and the source; past and unknown days are left out', () => {
    for (const id of Object.keys(FILE.mountains))
      for (const { DESCRIPTION } of events(id)) {
        expect(DESCRIPTION).toContain('Nem hiteles adat, nem veszélyjelzés.');
        expect(DESCRIPTION).toContain('CC BY 4.0');
      }
    const gap = structuredClone(FILE);
    gap.mountains['bakony']!.index[5] = null;
    expect(events('bakony', '2026-12-25T10:00:00Z', gap).map((d) => d['DTSTART'])).toEqual([
      '20261225',
      '20261226',
    ]);
  });

  test('the page of the range offers the subscription', () => {
    const page = html('bakony');
    expect(page).toContain('href="webcal://meteojoy.com/hu/bakony.ics"');
    expect(page).toContain('?cid=webcal%3A%2F%2Fmeteojoy.com%2Fhu%2Fbakony.ics"');
    expect(page).toContain(`<pre>${ORIGIN}/hu/bakony.ics</pre>`);
    expect(html(undefined)).not.toContain('.ics');
  });
});

test.describe('the Worker', () => {
  const network = globalThis.fetch;
  /** A `public` mappa fájljai, minden másra 404. */
  const env = {
    ASSETS: {
      fetch: async (request: Request) => {
        const file = join(PUBLIC, new URL(request.url).pathname);
        return existsSync(file) && !file.endsWith('public')
          ? new Response(readFileSync(file), {
              headers: file.endsWith('.svg') ? { 'content-type': 'image/svg+xml' } : {},
            })
          : new Response('not found', { status: 404 });
      },
    },
  };
  const visit = (path: string) => worker.fetch(new Request(ORIGIN + path), env);
  const clock = Date.now;

  test.beforeEach(() => {
    // ma kezdődő futás: a Worker az órát nézi
    const index = shifted(new Date().toISOString().slice(0, 10));
    globalThis.fetch = async (input) =>
      String(input).endsWith('/latest.json')
        ? Response.json({ run_id: FILE.run_id, published_at: TUESDAY })
        : Response.json(String(input).includes('/history/') ? MONTHS : index);
  });
  test.afterEach(() => {
    globalThis.fetch = network;
    Date.now = clock;
  });

  test('sends the security headers of the static files, with a CSP that allows no script', async () => {
    const headers = (await visit('/hu/bakony')).headers;
    const expected = readFileSync(join(PUBLIC, '_headers'), 'utf8').matchAll(
      /^ {2}([\w-]+): (.+)$/gm,
    );
    for (const [, name, value] of expected)
      if (name === 'Content-Security-Policy')
        expect(headers.get(name!)).not.toContain('script-src');
      else expect(headers.get(name!), name).toBe(value!.trim());
    expect(headers.get('content-type')).toBe('text/html; charset=utf-8');
  });

  test('answers 301 to the other spelling, 404 to an unknown range, 503 without data', async () => {
    const statuses = async () =>
      Object.fromEntries(
        await Promise.all(
          [
            '/hu/',
            '/hu',
            '/en/bakony/',
            '/hu/nowhere',
            '/hu/a/b',
            '/sitemap.xml',
            '/en/method',
            '/en/modszer',
          ].map(async (path) => [path, (await visit(path)).status] as const),
        ),
      );
    expect(await statuses()).toEqual({
      '/hu/': 200,
      '/hu': 301,
      '/en/bakony/': 301,
      '/hu/nowhere': 404,
      '/hu/a/b': 404,
      '/sitemap.xml': 200,
      '/en/method': 200,
      '/en/modszer': 301,
    });
    expect((await visit('/hu')).headers.get('location')).toBe(`${ORIGIN}/hu/`);
    expect((await visit('/en/modszer')).headers.get('location')).toBe(`${ORIGIN}/en/method`);

    globalThis.fetch = async () => new Response('', { status: 500 });
    const failed = await visit('/hu/bakony');
    expect([failed.status, failed.headers.get('retry-after')]).toEqual([503, '300']);
    expect(await failed.text()).toContain('noindex');
    expect((await visit('/sitemap.xml')).status).toBe(503);
    expect((await visit('/hu/modszer')).status).toBe(200); // ehhez nem kell a futás
  });

  test('keeps the knowledge base hidden until it is out', async () => {
    const statuses = async (now: string) => {
      Date.now = () => Date.parse(now);
      const paths = ['/hu/tudastar', '/en/learn/freezing-rain', '/en/tudastar/inverzio/'];
      const responses = await Promise.all(paths.map(visit));
      Date.now = clock;
      return responses.map((r) => r.headers.get('location') ?? r.status);
    };
    expect(await statuses('2027-01-03T10:59:59Z')).toEqual([404, 404, 404]);
    expect(await statuses(PUBLISHED)).toEqual([
      200,
      200,
      `${ORIGIN}/en/learn/temperature-inversion`,
    ]);
  });

  test('lets other websites show the picture, but not the page', async () => {
    const policy = async (path: string) => {
      const { status, headers } = await visit(path);
      return [status, headers.get('content-type'), headers.get('cross-origin-resource-policy')];
    };
    const svg = 'image/svg+xml; charset=utf-8';
    expect(await policy('/hu/bakony')).toEqual([200, 'text/html; charset=utf-8', 'same-origin']);
    expect(await policy('/hu/bakony.svg')).toEqual([200, svg, 'cross-origin']);
    expect(await policy('/en/top5.svg')).toEqual([200, svg, 'cross-origin']);
    for (const path of ['/hu/nowhere.svg', '/hu/method.svg', '/hu/map.svg', '/hu/.svg'])
      expect((await visit(path)).status, path).toBe(404);

    globalThis.fetch = async () => new Response('', { status: 500 });
    const failed = await visit('/hu/bakony.svg');
    expect([failed.status, failed.headers.get('cache-control')]).toEqual([503, 'no-store']);
    expect(await failed.text()).toContain('Az előrejelzés most nem érhető el');
  });

  test('serves the calendar of a range; without data the calendar app keeps what it has', async () => {
    const calendar = await visit('/hu/bakony.ics');
    expect(calendar.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect((await calendar.text()).match(/BEGIN:VEVENT/g)).toHaveLength(6);
    for (const path of [
      '/hu/nowhere.ics',
      '/hu/top5.ics',
      '/hu/method.ics',
      '/hu/map.ics',
      '/hu/.ics',
    ])
      expect((await visit(path)).status, path).toBe(404);

    globalThis.fetch = async () => new Response('', { status: 500 });
    expect((await visit('/hu/bakony.ics')).status).toBe(503);
  });

  test('every picture appears on another website, and its texts fit', async ({ page }) => {
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== ORIGIN)
        return route.fulfill({
          contentType: 'text/html',
          body: `<img src="${ORIGIN}/hu/bakony.svg" alt="MeteoJoy">`,
        });
      const response = await visit(url.pathname);
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    });
    await page.goto('https://example.org/');
    await expect
      .poll(() => page.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(440);

    for (const lang of ['hu', 'en'] as const)
      for (const id of [undefined, ...Object.keys(FILE.mountains)]) {
        const svg = picture({ lang, id, svg: true }, data(), Date.parse(TUESDAY))!;
        // a legszélesebb gyakori rendszerbetű Linuxon, illetve Windowson és macOS-en
        await page.setContent(svg.replace('system-ui', "'DejaVu Sans',Verdana"));
        const outside = await page.evaluate(() => {
          const boxes = [...document.querySelectorAll('text')].map((text) => ({
            text: text.textContent,
            box: text.getBoundingClientRect(),
          }));
          const frame = document.querySelector('svg')!.getBoundingClientRect();
          const logo = document.querySelector('svg svg')!.getBoundingClientRect();
          return boxes
            .filter(
              ({ box }) =>
                box.right > frame.right - 12 ||
                boxes.some(
                  (other) =>
                    other.box.top === box.top &&
                    other.box.left > box.left &&
                    other.box.left < box.right + 2,
                ) ||
                box.bottom > frame.bottom ||
                (box.right > logo.left && box.bottom > logo.top && box.top < logo.bottom),
            )
            .map(({ text }) => text);
        });
        expect(outside, `${lang} ${id}`).toEqual([]);
      }
  });

  test.describe('the shared link of the map', () => {
    const QUERY = '?a=hiking&d=2026-12-26T23&lat=47.8&lon=19.9&z=9&p=47.872,20.013';
    const BROWSER = { 'sec-fetch-dest': 'document', 'user-agent': 'Mozilla/5.0' };
    const open = (path: string, headers: Record<string, string> = {}) =>
      worker.fetch(new Request(ORIGIN + path, { headers }), env);
    const card = async (response: Response) => {
      const page = await response.text();
      const tag = (name: string) =>
        new RegExp(`property="og:${name}" content="([^"]*)"`).exec(page)?.[1];
      return { page, title: tag('title'), image: tag('image'), url: tag('url') };
    };
    let asked: string[];
    const answer = (body: unknown) => {
      asked = [];
      globalThis.fetch = async (input) => {
        asked.push(String(input));
        return Response.json(body);
      };
    };

    test('takes a browser to the same view of the map, without asking for the name', async () => {
      answer(null);
      const response = await open(`/hu/map${QUERY}`, BROWSER);
      expect(response.status).toBe(302);
      expect(response.headers.get('location')).toBe(`${ORIGIN}/${QUERY}`);
      expect(asked).toEqual([]);
      // más oldalra nem vihet
      const away = await open('/hu/map?//evil.example/', BROWSER);
      expect(new URL(away.headers.get('location')!).origin).toBe(ORIGIN);
    });

    test('gives a crawler the place and the local day in the language of the link', async () => {
      answer({ place: { name: 'Mátraháza' }, within: false });
      const hu = await card(await open(`/hu/map${QUERY}`));
      // 23 óra UTC itthon már a következő nap
      expect(hu.title).toBe('Mátraháza közelében · december 27., vasárnap');
      expect(hu.image).toBe(`${ORIGIN}/share-hu.png`);
      expect(asked).toEqual([
        'https://api.meteojoy.com/api/places/nearest?lat=47.872&lon=20.013&lang=hu',
      ]);
      // a Facebook az `og:url` címére vinne, a kereső pedig a térképet minden pontra felvenné
      expect(hu.url).toBeUndefined();
      expect(hu.page).toContain('<meta name="robots" content="noindex">');

      answer({ place: { name: 'Kékes' }, within: true });
      const iMessage = {
        ...BROWSER,
        'user-agent': 'facebookexternalhit/1.1 Facebot Twitterbot/1.0',
      };
      const en = await card(await open(`/en/map${QUERY}`, iMessage));
      expect(en.title).toBe('Kékes · Sunday, December 27');
      expect(en.image).toBe(`${ORIGIN}/share.png`);
      for (const image of ['share.png', 'share-hu.png'])
        expect(readFileSync(join(PUBLIC, image)).readUInt32BE(16), image).toBe(1640);
    });

    test('still answers without a name, a day or a valid parameter', async () => {
      globalThis.fetch = async () => new Response('', { status: 500 });
      expect((await card(await open(`/hu/map${QUERY}`))).title).toBe(
        'Hol lesz jó idő túrázni? · december 27., vasárnap',
      );
      answer({ place: { name: '<b>"&' }, within: true });
      expect((await card(await open('/hu/map?p=47.5,19'))).title).toBe('&#60;b&#62;&#34;&#38;');
      const broken = await card(await open('/hu/map?p=1,2,3&d=2026-99-99&x="><script>'));
      expect(broken.title).toBe('Hol lesz jó idő túrázni?');
      expect(broken.page).not.toContain('<script');
    });
  });

  for (const path of [
    '/hu/',
    '/hu/bakony',
    '/en/rax-schneeberg',
    '/hu/modszer',
    '/en/method',
    '/hu/tudastar',
    '/hu/tudastar/inverzio',
    '/en/learn/temperature-inversion',
    '/hu/tudastar/onos-eso',
    '/en/learn/freezing-rain',
    '/hu/tudastar/fon-es-bora',
    '/en/learn/foehn-and-bora',
    '/hu/tudastar/eso-es-szel-a-hegyen',
    '/en/learn/mountain-rain-and-wind',
    '/hu/map?d=2026-12-26',
  ])
    test(`${path} is readable on a phone and a desktop, in light and dark`, async ({ page }) => {
      // a tudásbázis a megjelenése előtt 404
      if (/tudastar|learn/.test(path)) Date.now = () => Math.max(clock(), Date.parse(PUBLISHED));
      await page.route(`${ORIGIN}/**`, async (route) => {
        const response = await worker.fetch(new Request(route.request().url()), env);
        await route.fulfill({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await page.goto(ORIGIN + path);
      // a beágyazás része is, kinyitva
      for (const part of await page.locator('summary').all()) await part.click();
      for (const [width, colorScheme] of [
        [360, 'light'],
        [1280, 'dark'],
      ] as const) {
        await page.setViewportSize({ width, height: 800 });
        await page.emulateMedia({ colorScheme });
        // a hat nap görgetés nélkül kifér: a hétvége az utolsó oszlopokban van
        const overflow = await page.evaluate(() =>
          [document.documentElement, ...document.querySelectorAll('.wide')].map(
            (element) => element.scrollWidth - element.clientWidth,
          ),
        );
        expect(overflow).toEqual(overflow.map(() => 0));
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
        await page.screenshot({
          path: test.info().outputPath(`${width}-${colorScheme}.png`),
          fullPage: true,
        });
      }
      expect(errors).toEqual([]);
    });
});
