import { type Page, expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SAMPLE, decodePng, indexAt, indexColor, overWhite, project, rampColor } from './reference';
import { stubApi } from './api';

const VIEW = { lon: 19.5, lat: 47.15, z: 6 };
const DAY0 = 'free/runs/2026120900/hiking/day/2026-12-09.pmtiles';
const DAY1 = 'free/runs/2026120900/hiking/day/2026-12-10.pmtiles';
const P_DAY0 = 'free/runs/2026120900/hiking/predictability/day/2026-12-09.pmtiles';
const P_DAY1 = 'free/runs/2026120900/hiking/predictability/day/2026-12-10.pmtiles';
const OPACITY = 0.8 ** (1 / 2.2); // INDEX_OPACITY, a deck.gl gammakorrekciójával
/** Bizonytalansággal (alapból be): 0 %-os predictability 0,5, 100 %-os 1, ugyanazzal a gammával. */
const certainty = (p: number) => (0.5 + (0.5 * p) / 100) ** (1 / 2.2);
// Szárazföldi pontok a jobb oldalon, a panelektől távol.
const POINTS: [number, number][] = [
  [20.3, 47.5],
  [21.2, 46.6],
  [21.8, 48.0],
  [19.9, 46.4],
];

/** Üres alaptérkép (fehér háttér, egy üres feliratréteg): az eredmény hálózat- és betűfüggetlen. */
const BLANK_STYLE = {
  version: 8,
  sources: { empty: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } },
    { id: 'labels', type: 'symbol', source: 'empty' },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: BLANK_STYLE }),
  );
  await stubApi(page);
});

async function open(page: Page, day = '2026-12-09') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`/?a=hiking&d=${day}&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}`);
  await expect(page.locator('.map canvas').first()).toBeVisible({ timeout: 30_000 });
  return errors;
}

/**
 * A térkép kész képe: addig vár, amíg minden mért pont színes (a csempéje megérkezett), és két
 * egymást követő képen azonos (a durvább csempét a végleges felváltotta). A WebGL CPU-n fut, két
 * párhuzamos böngészővel ez lassú gépen 5 s-nál tovább is tarthat.
 */
async function mapPixels(page: Page) {
  const map = page.locator('.map');
  const box = await map.boundingBox();
  if (!box) throw new Error('Map is not visible');
  const view = { ...VIEW, width: box.width, height: box.height };
  const shot = async () => {
    const image = decodePng(await map.screenshot());
    return { image, key: POINTS.map(([lon, lat]) => pixel(image, project(lon, lat, view))).join() };
  };
  let last = await shot();
  await expect
    .poll(
      async () => {
        const next = await shot();
        const colored = POINTS.every(([lon, lat]) =>
          pixel(next.image, project(lon, lat, view)).some((c) => c < 250),
        );
        const settled = colored && next.key === last.key;
        last = next;
        return settled;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  return (lon: number, lat: number) => pixel(last.image, project(lon, lat, view));
}

function pixel(image: ReturnType<typeof decodePng>, [x, y]: [number, number]): number[] {
  // a képernyőkép eszközpixelben van (deviceScaleFactor 1)
  const at = (y * image.width + x) * image.channels;
  return [...image.data.subarray(at, at + 3)];
}

function expectColor(actual: number[], expected: number[], tolerance: number) {
  actual.forEach((c, i) => expect(Math.abs(c - expected[i])).toBeLessThanOrEqual(tolerance));
}

test('colours the map from the index data (golden pixels)', async ({ page }) => {
  const errors = await open(page);
  const at = await mapPixels(page);
  for (const [lon, lat] of POINTS) {
    const opacity = certainty(await indexAt(P_DAY0, lon, lat));
    const expected = overWhite(await indexColor(await indexAt(DAY0, lon, lat)), opacity);
    expectColor(at(lon, lat), expected, 4);
  }
  expect(errors).toEqual([]);
});

test('switching the uncertainty off gives the plain index opacity', async ({ page }) => {
  await open(page);
  await mapPixels(page);
  await page.locator('summary', { hasText: 'Layers' }).click();
  await page.getByRole('checkbox', { name: 'Uncertainty' }).uncheck();
  await page.waitForTimeout(500);
  const at = await mapPixels(page);
  for (const [lon, lat] of POINTS) {
    const expected = overWhite(await indexColor(await indexAt(DAY0, lon, lat)), OPACITY);
    expectColor(at(lon, lat), expected, 4);
  }
});

test('blends two days by value, not by colour', async ({ page }) => {
  await open(page);
  // a csúszka a naptári órát adja: az első nap közepe 12, a másodiké 36, félúton 24
  await page.getByRole('slider').evaluate((el: HTMLInputElement) => {
    el.value = '24';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(500);
  const at = await mapPixels(page);
  for (const [lon, lat] of POINTS) {
    const value = ((await indexAt(DAY0, lon, lat)) + (await indexAt(DAY1, lon, lat))) / 2;
    const p = ((await indexAt(P_DAY0, lon, lat)) + (await indexAt(P_DAY1, lon, lat))) / 2;
    expectColor(at(lon, lat), overWhite(await indexColor(value), certainty(p)), 4);
  }
});

/**
 * A mintában nincs nyers réteg: az index csempéi állnak a helyükön, más skálával (az 50 pont itt
 * 5 mm/h, napi nézetben 25 mm, illetve 5 °C).
 */
async function stubRawLayers(page: Page) {
  const path = join(SAMPLE, 'free/runs/2026120900/manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  const raw = (variable: string, type: string, scale: number, offset: number, unit: string) =>
    manifest.layers
      .filter((l: { kind: string; time: { type: string } }) => l.kind === 'index')
      .filter((l: { time: { type: string } }) => l.time.type === type)
      .map((l: { id: string }) => ({
        ...l,
        id: `${variable}/${l.id}`,
        kind: 'raw',
        activity: undefined,
        variable,
        encoding: { scale, offset, nodata: 255, unit },
      }));
  manifest.layers.push(
    ...raw('precip', 'hour', 0.1, 0, 'mm/h'),
    ...raw('precip', 'day', 0.5, 0, 'mm'),
    ...raw('t2m', 'day', 0.5, -20, '°C'),
  );
  await page.route('**/manifest.json', (r) => r.fulfill({ json: manifest }));
}

test('shows the weather instead of the index, at night too', async ({ page }) => {
  await stubRawLayers(page);
  const errors = await open(page, '2026-12-09T03');
  await mapPixels(page);
  await page.locator('summary', { hasText: 'Layers' }).click();
  const weather = page.getByRole('combobox', { name: 'Weather instead of the index' });
  // csak az van a listában, amire a nézetnek van kockája
  await expect(weather.getByRole('option')).toHaveText(['none', 'Precipitation']);
  await weather.selectOption('Precipitation');
  const legend = page.locator('mj-legend');
  await expect(legend).toContainText('Precipitation, mm/h');
  await expect(legend.locator('.ticks span')).toHaveText(['0', '0.5', '2', '5', '10+']);
  await page.waitForTimeout(500);
  let at = await mapPixels(page);
  const HOUR3 = 'free/runs/2026120900/hiking/hour/2026-12-09T03.pmtiles';
  for (const [lon, lat] of POINTS) {
    const value = 0.1 * (await indexAt(HOUR3, lon, lat));
    const expected = overWhite(await rampColor('rain', value, [0, 0.5, 2, 5, 10]), OPACITY);
    expectColor(at(lon, lat), expected, 5);
  }

  // napi nézetben ugyanaz a változó a nap összege, más skálával
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await expect(legend).toContainText('Precipitation of the day, mm');
  await page.waitForTimeout(500);
  at = await mapPixels(page);
  for (const [lon, lat] of POINTS) {
    const value = 0.5 * (await indexAt(DAY0, lon, lat));
    const expected = overWhite(await rampColor('rain', value, [0, 2, 10, 25, 50]), OPACITY);
    expectColor(at(lon, lat), expected, 5);
  }
  expect(errors).toEqual([]);
});

test('reads the weather layer at a point, one layer at a time', async ({ page }) => {
  await stubRawLayers(page);
  await page.goto('/?a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6&p=47.5,19.05');
  const bubble = page.locator('mj-point-summary');
  await expect(bubble.locator('.score')).toBeVisible({ timeout: 30_000 });
  await expect(bubble.locator('.reading')).toHaveCount(0);

  await page.locator('summary', { hasText: 'Layers' }).click();
  const weather = page.getByRole('combobox', { name: 'Weather instead of the index' });
  await weather.selectOption('Temperature');
  await expect(bubble.locator('.reading')).toHaveText(/^\s*Highest temperature: −?-?\d+ °C\s*$/);
  await expect(page.locator('mj-legend .ticks span')).toHaveText(['−20', '−10', '0', '20', '40+']);

  // a másik „az index helyett” réteg leváltja, az üres választás pedig visszahozza az indexet
  await page.getByRole('checkbox', { name: 'Predictability' }).check();
  await expect(weather).toHaveValue('');
  await expect(bubble.locator('.reading')).toHaveCount(0);
  await weather.selectOption('Precipitation');
  await expect(page.getByRole('checkbox', { name: 'Predictability' })).not.toBeChecked();
  await weather.selectOption('none');
  await expect(page.locator('mj-legend')).toContainText('Hiking index');
});

test('hides the index from the layer selector', async ({ page }) => {
  await open(page);
  await mapPixels(page);
  await page.locator('summary', { hasText: 'Layers' }).click();
  await page.getByRole('checkbox', { name: 'Weather index' }).uncheck();
  await page.waitForTimeout(500);
  const image = decodePng(await page.locator('.map').screenshot());
  const box = await page.locator('.map').boundingBox();
  const [x, y] = project(...POINTS[0], { ...VIEW, width: box!.width, height: box!.height });
  expect(pixel(image, [x, y])).toEqual([255, 255, 255]);
});

test('keeps the activity, the day and the view in the URL', async ({ page }) => {
  await open(page, '2026-12-10');
  await page.getByRole('button', { name: 'Hourly' }).click();
  await expect(page).toHaveURL(/d=2026-12-10T00/);
  await expect(page).toHaveURL(/a=hiking/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Hourly' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('falls back to CPU-coloured raster tiles without WebGL2', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      return type === 'webgl2' ? null : getContext.call(this, type as '2d', ...(rest as []));
    } as typeof getContext;
  });
  const errors = await open(page);
  const at = await mapPixels(page);
  for (const [lon, lat] of POINTS) {
    const expected = overWhite(await indexColor(await indexAt(DAY0, lon, lat)), OPACITY);
    expectColor(at(lon, lat), expected, 12); // raszteres átméretezés, fél pixeles eltolás
  }
  expect(errors).toEqual([]);
});

test('looks the same as the approved image (visual regression)', async ({ page }) => {
  await open(page);
  await mapPixels(page);
  await expect(page.locator('.map')).toHaveScreenshot('hiking-2026-12-09.png', {
    // az idősáv csúszkája és buboréka kilóg a dobozából, ezért minden leszármazottja is maszkolt
    mask: [
      page.locator('.bar'), // a térkép a fejléc alatt fut
      page.locator('.toolbar'),
      page.locator('.dock .bottom, .dock .bottom *'),
      page.locator('.attribution'),
    ],
    maxDiffPixelRatio: 0.01,
  });
});

test('the point popup shows the same index as the map', async ({ page }) => {
  const errors = await open(page);
  await mapPixels(page); // a térkép kész, a kattintás már a végleges nézetre megy
  const box = await page.locator('.map').boundingBox();
  if (!box) throw new Error('Map is not visible');
  const [lon, lat] = POINTS[0];
  const [x, y] = project(lon, lat, { ...VIEW, width: box.width, height: box.height });
  await page.locator('.map').click({ position: { x, y } });

  const value = page.locator('.mj-popup mj-point-summary .value');
  await expect(value).toHaveText(/^\d+$/, { timeout: 15_000 });
  const expected = await indexAt(DAY0, lon, lat);
  expect(Math.abs(Number(await value.textContent()) - expected)).toBeLessThanOrEqual(2);
  // a predictability ugyanaz, mint ami a térkép átlátszóságát adja; a minta mindkét napját fedi az ENS
  const share = page.locator('.mj-popup .certainty');
  await expect(share).toHaveText(/^Predictability: \d+%$/);
  const p = await indexAt(P_DAY0, lon, lat);
  expect(Math.abs(Number((await share.textContent())!.match(/\d+/)![0]) - p)).toBeLessThanOrEqual(
    2,
  );
  await expect(page).toHaveURL(/[?&]p=47\.\d*,20\.\d*/);
  await expect(page.locator('mj-point-summary h2')).toBeFocused();
  expect(errors).toEqual([]);
});

test('a point loads even if the server first answers a range request with the whole file', async ({
  page,
}) => {
  let answers = 0;
  await page.route('**/points.pmtiles', (route) =>
    answers++ ? route.fallback() : route.fulfill({ status: 200, body: Buffer.alloc(100_000) }),
  );
  await page.goto('/?a=hiking&d=2026-12-09&p=47.873,20.008');
  await expect(page.locator('mj-point-summary .value')).toHaveText(/^\d+$/, { timeout: 30_000 });
  expect(answers).toBeGreaterThan(1);
});

test('restores and closes the point popup from the URL', async ({ page }) => {
  await page.goto(
    `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
  );
  const summary = page.locator('mj-point-summary');
  await expect(summary.locator('.value')).toHaveText(/^\d+$/, { timeout: 30_000 });
  await summary.getByRole('button', { name: 'Close' }).click();
  await expect(summary).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]p=/);
});

test('the popup shows the best window as a range and marks night hours', async ({ page }) => {
  const url = (d: string) =>
    `/?a=hiking&d=${d}&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`;
  const summary = page.locator('mj-point-summary');
  await page.goto(url('2026-12-09'));
  await expect(summary).toContainText(/Best window: .+–.+ \(index: \d+\)/, { timeout: 30_000 });
  await expect(summary).toContainText('Sunshine about 5 h');
  // decemberben nem kell védekezni: az UV-index csak a részleteknél látszik
  await expect(summary).not.toContainText('UV index');

  // 18 UTC-kor Magyarországon már sötét van: a túrázás órás indexe nem értelmes
  await page.goto(url('2026-12-09T18'));
  await expect(summary.locator('.verdict')).toHaveText('Night', { timeout: 30_000 });
  await expect(summary.locator('.value')).toHaveText('–');
  await expect(summary).toContainText('not meaningful in the dark');
});

test('the details name the best start for the chosen length', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-09T05:00:00Z');
  await page.goto(
    `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
  );
  await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
  const panel = page.locator('mj-point-panel');
  await expect(panel).toContainText(/Best start .+, back by .+ \(index: \d+\)/);
  await expect(panel).toContainText('UV index about 1 (low)');
  const length = panel.getByLabel('How long will you be out?');
  await expect(length).toHaveValue('4');
  await length.selectOption('10');
  await expect(panel).toContainText('not enough daylight');
});

test('the sun path shows the sun at the map centre for the slider time', async ({ page }) => {
  await page.goto(`/?a=hiking&d=2026-12-09T09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}`);
  const sun = page.getByRole('img', { name: /^Sun at the map centre: rises .+, sets .+/ });
  await expect(sun).toHaveAttribute('aria-label', /highest \d+°\. Now \d+°\.$/, {
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Daily' }).click();
  await expect(sun).toHaveAttribute('aria-label', /highest \d+°\.$/);
});

test('the day strip shows the day index and switches the day', async ({ page }) => {
  await open(page);
  const days = page.getByRole('group', { name: 'Days' }).getByRole('button');
  await expect(days.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(days.first()).toHaveAttribute('aria-label', /: index \d+$/);
  // a nap szélére kattintva a fogantyú a nap közepére (12 óra) ugrik
  const slider = page.locator('mj-day-strip input[type="range"]');
  await slider.click({ position: { x: 30, y: 12 } });
  await expect(slider).toHaveValue('12');
  await days.nth(1).click();
  await expect(page).toHaveURL(/d=2026-12-10/);
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true');
});

test('the day strip keeps its colours while the series of the new centre loads', async ({
  page,
}) => {
  await open(page);
  const day = page.getByRole('group', { name: 'Days' }).getByRole('button').first();
  await expect(day).toHaveAttribute('aria-label', /: index \d+$/, { timeout: 30_000 });
  const before = await day.getAttribute('style');

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/points.pmtiles', async (route) => {
    await held;
    await route.continue();
  });
  const request = page.waitForRequest('**/points.pmtiles');
  const response = page.waitForResponse('**/points.pmtiles');
  await page.locator('.map canvas').first().focus();
  await page.keyboard.press('ArrowRight');
  await request;
  await page.waitForTimeout(300); // a töltés alatti állapot kirajzolódik
  expect(await day.getAttribute('style')).toBe(before);

  release();
  await response;
  await expect(day).toHaveAttribute('aria-label', /: index \d+$/);
});

test('the time bubble of the slider shows 0-24 h and is not cut off at the start', async ({
  page,
}) => {
  await page.goto(`/?a=hiking&d=2026-12-09T15&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}`);
  const tip = page.locator('mj-day-strip .tip');
  await expect(tip).toHaveText('15:00', { timeout: 30_000 });
  await page.getByRole('slider', { name: 'Time' }).press('Home');
  await expect(tip).toHaveText('00:00');
  const cut = await tip.evaluate(
    (el) => el.closest('.scroller')!.getBoundingClientRect().left - el.getBoundingClientRect().left,
  );
  expect(cut).toBeLessThanOrEqual(0);
});

// a jelmagyarázatban van a zivatarréteg „Nem veszélyjelzés” sora és a hivatalos figyelmeztetések linkje
for (const width of [1280, 900]) {
  test(`the details do not cover the legend at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(
      `/?a=hiking&d=2026-12-09T12&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
    );
    await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
    await expect(page.locator('mj-point-panel mj-outlook')).toBeAttached({ timeout: 30_000 });
    const card = (await page.locator('.toolbar .card').boundingBox())!;
    const details = (await page.locator('mj-point-panel').boundingBox())!;
    expect(details.y).toBeGreaterThanOrEqual(card.y + card.height);
    expect(details.height).toBeGreaterThan(300);
  });
}

test('opens the details with the meteogram and keeps them for the next point', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(
    `/?a=hiking&d=2026-12-09T12&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
  );
  const details = page.getByRole('button', { name: 'Details' });
  await details.click({ timeout: 30_000 });
  await expect(details).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('mj-point-panel h2')).toBeFocused();
  const charts = page.locator('mj-meteogram [role="img"]');
  await charts.first().scrollIntoViewIfNeeded({ timeout: 30_000 });
  await expect(charts).toHaveCount(3);
  await expect(charts.nth(1)).toHaveAttribute('aria-label', /^Temperature from -?\d+ to -?\d+ °C/);
  await expect(page.locator('mj-meteogram canvas')).toHaveCount(3);
  // ENS-csóva: a minta pontcsomagjában az index, a hőmérséklet és a szél sávja is megvan
  await expect(page.locator('mj-meteogram .note')).toHaveText('Shaded band: ENS range 10–90%');
  // az EPSgram a részletekben: a térkép napja benyomva, egy másik napra koppintva oda ugrik
  const outlook = page.locator('mj-point-panel mj-outlook button');
  await expect(outlook).toHaveCount(2);
  await expect(outlook.first()).toHaveAttribute('aria-pressed', 'true');
  await outlook.nth(1).click();
  await expect(page).toHaveURL(/d=2026-12-10/);
  await expect(outlook.nth(1)).toHaveAttribute('aria-pressed', 'true');
  // az elmúlt év: a minta ezen a környéken tartalmazza (sample-run/README.md)
  const year = page.locator('mj-year-chart');
  await year.scrollIntoViewIfNeeded();
  await expect(year).toContainText(/[1-9][\d,]* of [34],\d{3} daylight hours were excellent/);
  await expect(year.locator('.plot span')).toHaveCount(12);
  expect(
    await year.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, canvas.height / 2, canvas.width, 1);
      return data.filter((_, i) => i % 4 === 3 && data[i] === 255).length / canvas.width;
    }),
  ).toBeGreaterThan(0.9); // délben (majdnem) minden napnak van csíkja
  // rámutatásra a nap dátuma és indexe, a kurzor elhagyja: eltűnik
  await year.locator('canvas').hover();
  await expect(year.locator('.day')).toHaveText(/[A-Z][a-z]{2} \d{1,2}, 2026: index \d+/);
  await year.locator('figcaption').hover();
  await expect(year.locator('.day')).toBeEmpty();

  // új pont a térkép bal felén: a részletek nyitva maradnak, az új pontra
  await page.locator('.map').click({ position: { x: 150, y: 450 } });
  await expect(page).not.toHaveURL(/p=47\.5,20\.3/);
  await expect(page.locator('mj-point-panel')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('scientific mode splits the index into points that add up, and lives in the URL', async ({
  page,
}) => {
  const url = (d: string, mode = '') =>
    `/?a=hiking&d=${d}&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3${mode}`;
  await page.goto(url('2026-12-09'));
  await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
  const table = page.locator('mj-breakdown table');
  const mode = page.getByRole('button', { name: 'Scientific mode' });
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  await expect(table).toHaveCount(0);
  await mode.click();
  await expect(page).toHaveURL(/m=sci/);
  await expect(table).toBeVisible(); // külön csomagban töltődik

  // 100 − a tényezők = az index, és ez ugyanaz a szám, mint a buborékban
  const numbers = async () =>
    (await table.locator('td:last-child').allInnerTexts()).map((n) => Number(n.replace('−', '-')));
  const adds = async () => {
    const all = await numbers();
    expect(all.length).toBeGreaterThanOrEqual(6); // ideális, négy tényező, index
    expect(all.slice(0, -1).reduce((a, b) => a + b)).toBe(all.at(-1));
    return all.at(-1);
  };
  const day = await adds();
  await expect(page.locator('mj-point-summary .value')).toHaveText(String(day));
  await expect(page.locator('mj-point-panel .reason')).toContainText(
    /^\s*The index is held back mostly by .+ \(.+\) (all day|(from|until|around|between) \d{2}:\d{2}.*)\./,
  );
  await expect(page.locator('mj-breakdown')).toContainText(/Biggest loss: .+ \(.+, \d{2}:\d{2}\)/);

  // a meteogram két további sávja: a napsugárzás, és a konvektív energia a zivatar esélyével
  const radiation = page.getByRole('img', { name: /^Solar radiation up to [1-9]\d+ W\/m²$/ });
  const storm = page.getByRole('img', { name: /^Convective energy \(CAPE\) up to \d+ J\/kg/ });
  await page.locator('figure.mj-meteogram').scrollIntoViewIfNeeded();
  await expect(radiation.locator('canvas')).toBeVisible();
  await expect(storm.locator('canvas')).toBeVisible();

  // egy órára mutatva a számok arra az órára szólnak, elhagyva visszaállnak
  const strip = table.locator('svg').first();
  await strip.hover({ position: { x: 5, y: 10 } });
  await expect(table.locator('caption')).toContainText(/Wed \d{2}:\d{2}|Wed, \d{2}:\d{2}/);
  await adds();
  await page.locator('mj-point-panel h2').hover();
  await expect(table.locator('caption')).toContainText('Dec 9');

  // megosztott link: a részleteknél nyílik; sötétben nincs mit boncolni
  await page.goto(url('2026-12-09T18', '&m=sci'));
  await expect(page.locator('mj-breakdown')).toContainText('not meaningful in the dark', {
    timeout: 30_000,
  });
  await mode.click();
  await expect(table).toHaveCount(0);
  await expect(radiation).toHaveCount(0);
  await expect(storm).toHaveCount(0);
  await expect(page).not.toHaveURL(/m=sci/);
});

test('a day with the median of the members does not blame the factors for the difference', async ({
  page,
}) => {
  // a minta napja a tagok mediánja lesz, feleakkora indexszel, mint ami a tényezőkből kijön
  await page.route('**/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    for (const layer of manifest.layers) if (layer.kind === 'index') layer.model = 'ifs-ens';
    for (const field of manifest.points.fields)
      if (/^hiking\/(index|day_mean)$/.test(field.id)) field.scale /= 2;
    await route.fulfill({ json: manifest });
  });
  await page.goto(
    `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3&m=sci`,
  );
  const panel = page.locator('mj-point-panel');
  await expect(panel.locator('.note').first()).toContainText('middle value of 50 forecasts', {
    timeout: 30_000,
  });
  await expect(panel.locator('.reason')).toContainText('the other forecasts');
  const members = page.getByRole('row', { name: /^Other forecasts −\d+$/ });
  const index = Number(await page.locator('mj-point-summary .value').innerText());
  // a futás indexe a kétszerese volt: a különbség a többi előrejelzésé, kerekítéssel
  const lost = Number((await members.getByRole('cell').last().innerText()).slice(1));
  expect(Math.abs(lost - index)).toBeLessThanOrEqual(3);
});

test('scientific mode puts the day of the other model beside the one on the map', async ({
  page,
}) => {
  // a minta egyetlen modellből van: a napi ENS-sáv két széle áll a másik modell helyén
  const ofOther: Record<string, object> = {
    'hiking/day_low': { id: 'hiking/ifs' },
    'hiking/day_high': { id: 't2m/ifs', variable: 't2m', unit: '°C' },
  };
  await page.route('**/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    for (const layer of manifest.layers) if (layer.kind === 'index') layer.model = 'icon-eu';
    for (const field of manifest.points.fields)
      if (ofOther[field.id])
        Object.assign(field, { kind: 'other_model', model: 'ifs' }, ofOther[field.id]);
    await route.fulfill({ json: manifest });
  });
  await page.goto(
    `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3&m=sci`,
  );
  const table = page.locator('mj-model-comparison table');
  await expect(table.getByRole('columnheader')).toHaveText(['ICON-EU', 'ECMWF IFS', 'Difference'], {
    timeout: 30_000,
  });
  const [shown, other, difference] = (
    await table
      .getByRole('row', { name: /^Index/ })
      .getByRole('cell')
      .allInnerTexts()
  ).map((n) => Number(n.replace('−', '-')));
  await expect(page.locator('mj-point-summary .value')).toHaveText(String(shown));
  expect(shown! + difference!).toBe(other);
  await expect(table.getByRole('row', { name: /^Highest temperature °C/ })).toHaveCount(1);
  await expect(page.locator('mj-model-comparison')).toContainText(
    Math.abs(difference!) < 20 ? 'is close' : 'far apart',
  );
});

test('the details show how the forecast of the day has changed', async ({ page }) => {
  // a mintafutásnak nincs előzménye: a napi ENS-sáv két széle áll két korábbi futás helyén
  const past: Record<string, string> = {
    'hiking/day_low': '2026-12-08T00:00:00Z',
    'hiking/day_high': '2026-12-08T12:00:00Z',
  };
  await page.route('**/manifest.json', async (route) => {
    const manifest = await (await route.fetch()).json();
    for (const field of manifest.points.fields) {
      const run = past[field.id];
      if (run) Object.assign(field, { id: `${field.id}/past`, kind: 'past_day_mean', run });
    }
    await route.fulfill({ json: manifest });
  });
  await page.goto(
    `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
  );
  await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
  const chart = page.locator('mj-revisions');
  await expect(chart.locator('figcaption')).toHaveText(/Wednesday$/);
  await expect(chart.locator('.dot')).toHaveCount(3);
  await expect(chart.locator('.label')).toHaveText(['Tue', '', 'Wed']);
  // az utolsó oszlop a mostani futás: ugyanaz a szám, mint a buborékban
  const [low, high, now] = (await chart.locator('.value').allInnerTexts()).map(Number);
  await expect(page.locator('mj-point-summary .value')).toHaveText(String(now));
  await expect(chart.locator('p')).toHaveText(
    `In the last 3 forecasts the daily index was between ${low} and ${high}. ` +
      `It fell by ${high! - now!} since the previous one.`,
  );
});

test('the best day of an activity is marked, and a tap on a day opens it on the map', async ({
  page,
}) => {
  test.slow();
  await page.clock.setFixedTime('2026-12-09T10:00:00Z'); // a mátrix a mai naptól mutat
  await page.goto(
    `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.873,20.008`,
  );
  await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
  const matrix = page.getByRole('table', { name: 'Best day for each activity' });
  const hiking = matrix.getByRole('row', { name: /^Hiking/ }).getByRole('cell');
  await expect(hiking).toHaveCount(2);
  const values = (await hiking.allTextContents()).map(parseFloat);
  await expect(hiking.nth(values.indexOf(Math.max(...values)))).toContainText('best day');

  await hiking.nth(1).click({ force: true }); // a cella fölött az oszlop gombja van
  await expect(page).toHaveURL(/d=2026-12-10/);
  await expect(matrix.getByRole('button', { name: 'Thursday, December 10' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // a Kékesen a buborék, a lista és a táblázat is a csúcs indexe, nem a több száz méterrel lejjebbi
  await expect(page.locator('mj-point-summary .ring .value')).toHaveText(`${values[1]}`);
  await expect(page.locator('mj-point-panel .activities li')).toHaveText(
    new RegExp(`Hiking at the summit\\s*${values[1]}`),
  );
  await expect(page.locator('mj-point-panel .note')).toBeVisible();
});

test('the details fit the panel when it gets narrower', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto(
    `/?a=hiking&d=2026-12-09T12&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
  );
  await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
  // a grafikon csak a látótérbe érve töltődik be
  await page.locator('mj-point-panel mj-outlook').evaluate((el) => el.scrollIntoView());
  const chart = page.locator('mj-meteogram [role="img"]').first();
  await chart.scrollIntoViewIfNeeded({ timeout: 30_000 });
  await expect(page.locator('mj-meteogram canvas')).toHaveCount(3);
  // a vásznak szélessége fix: szűküléskor (ablak, görgetősáv) újra kell méretezni őket
  await page.setViewportSize({ width: 500, height: 900 });
  const content = page.locator('mj-point-panel .content');
  await expect.poll(() => content.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect
    .poll(() => chart.evaluate((el) => el.querySelector('canvas')!.clientWidth - el.clientWidth))
    .toBe(0);
});

test('the map shows a crosshair where a click picks a place', async ({ page }) => {
  await open(page);
  await page.mouse.move(900, 400);
  await expect(page.locator('.map canvas').first()).toHaveCSS('cursor', 'crosshair');
});

test('finds a place and opens its popup', async ({ page }) => {
  await page.route('**/api/places/search?*', (route) =>
    route.fulfill({
      json: {
        places: [
          {
            id: 'N1',
            name: 'Kékes',
            detail: 'Heves, Magyarország',
            lat: 47.873,
            lon: 20.008,
            kind: 'natural=peak',
          },
        ],
      },
    }),
  );
  const errors = await open(page);
  const search = page.getByRole('combobox', { name: 'Search places' });
  await search.fill('kkees');
  await expect(page.getByRole('option')).toHaveText([/Kékes\s*Heves, Magyarország/]);
  await search.press('ArrowDown');
  await expect(search).toHaveAttribute('aria-activedescendant', /-0$/);
  await search.press('Enter');
  await expect(page).toHaveURL(/[?&]p=47\.873,20\.008/);
  await expect(page.locator('mj-point-summary h2')).toContainText('Kékes');
  expect(errors).toEqual([]);
});

const EGER = {
  id: 'N2',
  name: 'Eger',
  detail: 'Heves, Hungary',
  lat: 47.9,
  lon: 20.37,
  kind: 'place=city',
};

test('names the point after the settlement it is in or near', async ({ page }) => {
  let within = false;
  const asked: string[] = [];
  await page.route('**/api/places/nearest?*', (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill({ json: { place: EGER, within } });
  });
  const url = `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.812,20.304`;
  await page.goto(url);
  const title = page.locator('mj-point-summary h2');
  await expect(title).toHaveText(/^\s*Near Eger\s+47\.81, 20\.30\s*$/, { timeout: 30_000 });
  expect(asked[0]).toBe('?lat=47.812&lon=20.304&lang=en');

  within = true;
  await page.reload();
  await expect(title).toHaveText(/^\s*Eger\s+47\.81, 20\.30\s*$/, { timeout: 30_000 });
});

test('goes to the own location, rounded to about 1 km', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 47.53162, longitude: 21.62447 });
  const errors = await open(page);
  await page.getByRole('button', { name: 'My location' }).click();
  await expect(page).toHaveURL(/[?&]p=47\.53,21\.62(&|$)/);
  await expect(page.locator('mj-point-summary .value')).toHaveText(/^\d+$/, { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('explains when the location is blocked', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'My location' }).click();
  await expect(page.locator('mj-locate-button [role=status]')).toHaveText(/blocks access/);
  await expect(page).not.toHaveURL(/[?&]p=/);
});

test('on a phone the details sheet is resized and closed by its handle', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    `/?a=hiking&d=2026-12-09&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
  );
  await page.getByRole('button', { name: 'Details' }).click({ timeout: 30_000 });
  const panel = page.locator('mj-point-panel');
  const handle = panel.getByRole('button', { name: 'Panel size' });
  const height = async () => (await panel.boundingBox())!.height;
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  const half = await height();

  await handle.click(); // koppintás: teljes, majd újra fél
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  expect(await height()).toBeGreaterThan(half * 1.3);
  // a teljes magas lap a kereső fölött van, a fejléce és a bezárógombja a helyén marad
  await expect(panel.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });

  const swipe = async (dy: number) => {
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + dy);
    await page.mouse.up();
  };
  await swipe(100);
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  expect(await height()).toBeCloseTo(half, 0);
  await swipe(100);
  await expect(panel).toHaveCount(0);
  await expect(page.locator('mj-point-summary')).toBeVisible();
});

test('a listed peak shows its summit forecast and the three-level table', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // a Kékes (47,8726, 20,00798) a z12-es csempéje déli szélétől 50 m-re van: a párosítás a
  // szomszéd csempébe is néz; a minta értékei 12 UTC-kor
  await page.goto(
    `/?a=hiking&d=2026-12-09T12&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.873,20.008`,
  );
  const summit = page.locator('mj-point-summary .summit');
  await expect(summit).toHaveText(
    'Summit, 12:00 -1 °C (feels like -24) · 27 km/h (gusts 43) · freezing level 720 m',
    { timeout: 30_000 },
  );
  // a nagy szám a csúcs indexe, nem a modell felszínéé, és a megbízhatóság (a felszíné) kimarad
  const score = page.locator('mj-point-summary .score');
  await expect(score.locator('.value')).toHaveText('18');
  await expect(score.locator('.activity')).toHaveText('Hiking · Summit, 12:00');
  await expect(score.locator('.verdict')).toHaveText('Bad');
  await expect(score.locator('.certainty')).toHaveCount(0);
  // az ég képe mellett is a csúcs hőmérséklete áll
  await expect(score.locator('.sky')).toHaveText('-1°');
  await expect(page.locator('mj-point-summary .note').first()).toHaveText('Partly cloudy.');
  await expect(summit.getByRole('img')).toHaveAccessibleName('west wind');

  await page.getByRole('button', { name: 'Details' }).click();
  // a panel listája ugyanazt a számot írja, mint a buborék
  await expect(page.locator('mj-point-panel .activities li')).toHaveText(
    /Hiking at the summit\s*18/,
  );
  const table = page.getByRole('region', { name: 'Peak forecast' }).getByRole('table');
  await table.scrollIntoViewIfNeeded();
  await expect(table.locator('.group')).toHaveText([
    'Summit · 1,014 m',
    'Middle · 640 m',
    'Valley · 267 m',
    'Freezing level',
    'Precipitation',
    'Cloud base',
  ]);
  await expect(table.locator('thead th')).toHaveCount(8); // a nap 3 óránként
  await expect(table.locator('thead .current')).toHaveText('12');
  // index és lökés csak a csúcson; a hó-hányad, mert a napon esik
  const rows = (group: number) => table.locator('tbody').nth(group).locator('th[scope=row]');
  const summitRows = ['index', '°C', 'feels like', 'km/h', 'gusts', 'cloud', 'snow %'];
  await expect(rows(0)).toHaveText(summitRows);
  await expect(rows(1)).toHaveText(['°C', 'feels like', 'km/h', 'cloud', 'snow %']);
  await expect(table.getByRole('img', { name: 'in cloud' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('on a phone the point stays visible above the sheet of a peak', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // a csúcs adata később jön meg, mint a ponté: a lap csak akkor nő meg
  await page.route('**/peaks.pmtiles', async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await page.goto('/?a=hiking&d=2026-12-09T12&lat=47.873&lon=20.008&z=8&p=47.873,20.008');
  const sheet = page.locator('.dock > mj-point-summary');
  await expect(sheet.locator('.summit')).toBeVisible({ timeout: 30_000 });
  const gap = async () => {
    const pin = (await page.locator('.maplibregl-marker').boundingBox())!;
    return (await sheet.boundingBox())!.y - (pin.y + pin.height);
  };
  await expect.poll(gap, { timeout: 10_000 }).toBeGreaterThanOrEqual(0);
});

test('the empty part of the toolbar lets clicks through to the map', async ({ page }) => {
  await open(page);
  const chip = await page.locator('.chips button').last().boundingBox();
  if (!chip) throw new Error('No activity chip');
  const target = await page.evaluate(
    ([x, y]) => {
      const e = document.elementFromPoint(x!, y!);
      return e?.tagName === 'CANVAS' ? 'CANVAS' : `${e?.tagName}.${e?.className}`;
    },
    [chip.x + chip.width + 16, chip.y + chip.height / 2],
  );
  expect(target).toBe('CANVAS');
});

// a mai telefonok fekve szélesebbek 48rem-nél, de alacsonyak: a mobilos lap kell, nem a buborék
for (const [width, height] of [
  [844, 390],
  [667, 375],
] as const) {
  test(`on a phone held sideways (${width} px) the point sheet stays usable`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(
      `/?a=hiking&d=2026-12-09T12&lat=${VIEW.lat}&lon=${VIEW.lon}&z=${VIEW.z}&p=47.5,20.3`,
    );
    const sheet = page.locator('.dock > mj-point-summary');
    await expect(sheet.locator('.ring')).toBeVisible({ timeout: 30_000 });
    await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
    const bar = (await page.getByRole('banner').boundingBox())!;
    expect((await sheet.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    await sheet.getByRole('button', { name: 'Details' }).click();
    await expect(page.locator('mj-point-panel h2')).toBeInViewport({ ratio: 1 });
    await page.locator('mj-point-panel').getByRole('button', { name: 'Close' }).click();
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toHaveCount(0);
  });
}

test('on a phone the layer list stays on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.locator('summary', { hasText: 'Layers' }).click();
  for (const layer of await page.locator('mj-layer-selector label').all()) {
    await expect(layer).toBeInViewport({ ratio: 1 });
  }
});

test('says when the forecast of a point cannot be loaded', async ({ page }) => {
  await page.route('**/free/runs/*/points.pmtiles', (route) => route.abort());
  await page.goto('/?a=hiking&d=2026-12-09&p=47.873,20.008&m=sci'); // a részletek is nyitva
  for (const part of ['mj-point-summary', 'mj-point-panel']) {
    await expect(page.locator(part).getByRole('alert')).toHaveText(
      'The point forecast could not be loaded.',
      { timeout: 30_000 },
    );
  }
});
