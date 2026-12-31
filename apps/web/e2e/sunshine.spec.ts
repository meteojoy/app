import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { stubApi } from './api';
import { SAMPLE, decodePng } from './reference';

const RUN = 'free/runs/2026120900';
const VIEW = 'lat=47.15&lon=19.5&z=6';
/** Üres, fehér alaptérkép: az eredmény hálózatfüggetlen. */
const BLANK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }],
};

/**
 * A mintában nincs napsütés- és változásréteg: minden nap az index-csempéje áll a helyükön. A
 * napsütés 12 órával eltolva, így a térképnek a skála világossárga végét kell mutatnia; a változás
 * az index maga, vagyis 30 pontnál nagyobb javulás, a skála türkiz vége.
 */
test.beforeEach(async ({ page }) => {
  await stubApi(page);
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: BLANK_STYLE }));
  const manifest = JSON.parse(await readFile(join(SAMPLE, RUN, 'manifest.json'), 'utf8'));
  const days = manifest.layers.filter(
    (l: { kind: string; time: { type: string } }) => l.kind === 'index' && l.time.type === 'day',
  );
  manifest.layers = [
    ...manifest.layers.filter((l: { kind: string }) => l.kind !== 'raw'),
    ...days.map((l: { time: { date: string } }) => ({
      ...l,
      id: `sunshine/day/${l.time.date}`,
      kind: 'raw',
      activity: undefined,
      variable: 'sunshine',
      encoding: { scale: 1, offset: 12, nodata: 255, unit: 'h' },
    })),
    ...days.map((l: { time: { date: string } }) => ({
      ...l,
      id: `hiking/change/day/${l.time.date}`,
      kind: 'change',
    })),
  ];
  await page.route('**/manifest.json', (r) => r.fulfill({ json: manifest }));
});

/** A térkép közepén lévő kis négyzet átlagszíne. */
async function centreColor(page: Page): Promise<[number, number, number]> {
  const box = (await page.locator('.map').boundingBox())!;
  const clip = { x: box.x + box.width / 2, y: box.y + box.height / 2, width: 40, height: 40 };
  const { data, channels, width, height } = decodePng(await page.screenshot({ clip }));
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += channels) {
    for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!;
  }
  return sum.map((s) => s / (width * height)) as [number, number, number];
}

/** Világossárga: a piros és a zöld is erős, a kék jóval gyengébb; az indexnél ilyen nincs. */
const sunny = async (page: Page) => {
  const [r, g, b] = await centreColor(page);
  return r > 235 && g > 225 && b < 190;
};

test('shows the sunshine hours instead of the index in the daily view', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`/?a=hiking&d=2026-12-09&${VIEW}`);
  await expect(page.locator('mj-legend')).toContainText('Hiking index', { timeout: 30_000 });
  await expect
    .poll(async () => (await centreColor(page))[2], { timeout: 30_000 })
    .toBeLessThan(250);
  expect(await sunny(page)).toBe(false);

  await page.locator('summary', { hasText: 'Layers' }).click();
  const option = page.getByRole('checkbox', { name: 'Sunshine hours' });
  await option.check();
  await expect.poll(() => sunny(page)).toBe(true);
  await expect(page.locator('mj-legend')).toContainText('Sunshine (estimate)');
  await expect(page.locator('mj-legend')).not.toContainText('Hiking index');

  // órás nézetben nincs ilyen réteg: az index jön vissza, és a választó sem kínálja
  await page.getByRole('button', { name: 'Hour' }).click();
  await expect(page.locator('mj-legend')).toContainText('Hiking index');
  await expect(option).toHaveCount(0);
  await expect.poll(() => sunny(page)).toBe(false);
  expect(errors).toEqual([]);
});

test('shows how the index has changed since yesterday, one such layer at a time', async ({
  page,
}) => {
  await page.goto(`/?a=hiking&d=2026-12-09&${VIEW}`);
  await expect(page.locator('mj-legend')).toContainText('Hiking index', { timeout: 30_000 });
  await page.locator('summary', { hasText: 'Layers' }).click();
  const sunshine = page.getByRole('checkbox', { name: 'Sunshine hours' });
  const change = page.getByRole('checkbox', { name: 'Change since yesterday' });
  await sunshine.check();
  await expect.poll(() => sunny(page), { timeout: 30_000 }).toBe(true);

  await change.check();
  await expect(sunshine).not.toBeChecked();
  await expect(page.locator('mj-legend')).toContainText('Index change since yesterday');
  await expect(page.locator('mj-legend')).toContainText('+30 · better');
  // türkiz: a piros a leggyengébb, a zöld és a kék közel azonos; az index zöldjében kevés a kék
  await expect
    .poll(async () => {
      const [r, g, b] = await centreColor(page);
      return r < 120 && g > 120 && Math.abs(g - b) < 40;
    })
    .toBe(true);

  await change.uncheck();
  await expect(page.locator('mj-legend')).toContainText('Hiking index');
});

test('shows how certain the forecast is, in the hourly view too', async ({ page }) => {
  await page.goto(`/?a=hiking&d=2026-12-09&${VIEW}`);
  const legend = page.locator('mj-legend');
  await expect(legend).toContainText('Fainter: less certain forecast', { timeout: 30_000 });
  await page.locator('summary', { hasText: 'Layers' }).click();
  const certainty = page.getByRole('checkbox', { name: 'Predictability' });
  await certainty.check();
  await expect(legend).toContainText('Predictability of the forecast');
  await expect(legend).toContainText('50% or less');
  await expect(legend).not.toContainText('Fainter');
  // lila: a kék a legerősebb és a zöld a leggyengébb; az index skáláján ilyen nincs
  const violet = async () => {
    const [r, g, b] = await centreColor(page);
    return b > r && r > g + 5;
  };
  await expect.poll(violet, { timeout: 30_000 }).toBe(true);

  await page.getByRole('button', { name: 'Hour' }).click();
  await expect(certainty).toBeChecked();
  await expect(legend).toContainText('Predictability of the forecast');
  await expect.poll(violet).toBe(true);
});
