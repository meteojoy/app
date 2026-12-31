import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type BrowserContext, expect, test } from '@playwright/test';
import type { Manifest } from '@meteojoy/contracts';
import { ORIGIN, SAMPLE, expectColoredMap, serveProduction, serveR2 } from './production';

const RUN = 'runs/2026120900';
const SIGNED = 'https://account.r2.cloudflarestorage.com/data/';
const LOCKED_DAY = '2026-12-11';
const VIEW = 'lat=47.15&lon=19.5&z=6';

/** Két nappal később, ugyanabban az alakban: `2026-12-09` vagy `2026-12-09T03:00:00Z`. */
const later = (time: string) => {
  const shifted = new Date(Date.parse(time) + 2 * 86_400_000).toISOString();
  return time.length === 10 ? shifted.slice(0, 10) : shifted.replace('.000', '');
};
const premium = (path: string) => path.replace(/^free/, 'premium');

/** A minta két napja még egyszer, két nappal később, Premium-fájlként. */
function withPremium(): Manifest {
  const manifest = JSON.parse(readFileSync(join(SAMPLE, `free/${RUN}/manifest.json`), 'utf8'));
  const days = manifest.layers.filter((l: { time: { type: string } }) => l.time.type === 'day');
  for (const layer of days)
    manifest.layers.push({
      ...layer,
      id: `${layer.id}/premium`,
      access: 'premium',
      path: premium(layer.path),
      time: { type: 'day', date: later(layer.time.date) },
    });
  for (const { packs } of [manifest.points, manifest.peaks])
    for (const pack of [...packs])
      packs.push({
        ...pack,
        access: 'premium',
        path: premium(pack.path),
        steps: pack.steps.map(later),
        days: pack.days.map(later),
      });
  manifest.trips.push({
    ...manifest.trips[0],
    access: 'premium',
    path: premium(manifest.trips[0].path),
  });
  return manifest;
}

/** Az éles környezet, a futásban Premium-napokkal; `until`: a látogató jogosultsága. */
async function serve(context: BrowserContext, until: string | null) {
  await serveProduction(context);
  const unsigned: string[] = [];
  const asked: string[][] = [];
  await context.route('**/manifest.json', (route) =>
    route.fulfill({ json: withPremium(), headers: { 'access-control-allow-origin': '*' } }),
  );
  await context.route('https://data.meteojoy.com/premium/**', (route) => {
    unsigned.push(route.request().url());
    return route.fulfill({ status: 403 });
  });
  await context.route('https://api.meteojoy.com/api/account/methods', (route) =>
    route.fulfill({
      json: { methods: ['email'], premium: true },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
  await context.route(`${ORIGIN}/api/premium`, (route) => route.fulfill({ json: { until } }));
  await context.route(`${ORIGIN}/api/premium/urls`, (route) => {
    const { paths } = route.request().postDataJSON() as { paths: string[] };
    asked.push(paths);
    const urls = Object.fromEntries(paths.map((path) => [path, `${SIGNED}${path}?signature=ok`]));
    return route.fulfill({ json: { urls, expires: new Date(Date.now() + 864e5).toISOString() } });
  });
  await context.route(`${SIGNED}**`, (route) =>
    new URL(route.request().url()).searchParams.get('signature') === 'ok'
      ? serveR2(route, ({ pathname }) => pathname.replace('/data/premium/', 'free/'))
      : route.fulfill({ status: 403 }),
  );
  return { asked, unsigned };
}

test('later days are locked without Premium, and their files are not asked for', async ({
  context,
  page,
}) => {
  const { asked, unsigned } = await serve(context, null);
  await page.goto(`${ORIGIN}/?a=hiking&d=${LOCKED_DAY}&${VIEW}&p=47.5,19.3`);
  const days = page.getByRole('group', { name: 'Days' });
  await expect(days.getByRole('button', { name: /: Premium$/ })).toHaveCount(2, {
    timeout: 30_000,
  });
  await expect(page.locator('mj-point-summary')).toContainText('This day is part of Premium.');
  expect(asked).toEqual([]);
  expect(unsigned).toEqual([]);
});

test('with Premium the later days open from signed addresses', async ({ context, page }) => {
  const errors: string[] = [];
  page.on('console', (m) => /security policy/i.test(m.text()) && errors.push(m.text()));
  const { asked, unsigned } = await serve(context, '2027-06-30T00:00:00Z');
  await page.goto(`${ORIGIN}/?a=hiking&d=${LOCKED_DAY}&${VIEW}`);
  await expectColoredMap(page); // a zárt nap térképe üres volna
  await page.locator('.map').click(); // a pont csak most nyílik: a buborékja a térkép közepét takarná

  const summary = page.locator('mj-point-summary');
  await expect(summary.locator('.ring .value')).toHaveText(/^\d+$/);
  const days = page.getByRole('group', { name: 'Days' });
  await expect(days.getByRole('button', { name: /: index \d+$/ })).toHaveCount(4);

  // ugyanaz a fájl, mint két nappal korábban: a szám is ugyanaz
  const premiumDay = await summary.locator('.ring .value').textContent();
  await days.getByRole('button').first().click();
  await expect(page).toHaveURL(/d=2026-12-09/);
  await expect(summary.locator('.ring .value')).toHaveText(premiumDay!);

  expect(asked).toHaveLength(1);
  expect(asked[0]!.every((path) => path.startsWith('premium/'))).toBe(true);
  expect(unsigned).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [who, until, count] of [
  ['without Premium the first days', null, 2],
  ['with Premium every day', '2027-06-30T00:00:00Z', 4],
] as const)
  test(`the favourite places have ${who}`, async ({ context, page }) => {
    const { unsigned } = await serve(context, until);
    await page.clock.setFixedTime('2026-12-09T10:00:00Z');
    await page.addInitScript(() =>
      localStorage.setItem(
        'mj-favorites',
        JSON.stringify([
          { lat: 47.2, lon: 19.1, name: 'Lake' },
          { lat: 47.873, lon: 20.008, name: 'Kékes', elevation: 1014 },
        ]),
      ),
    );
    await page.goto(`${ORIGIN}/favorites?a=hiking&d=2026-12-09&${VIEW}`);
    const panel = page.locator('mj-favorites-page');
    const days = panel.getByRole('group', { name: 'Which day?' }).getByRole('button');
    await expect(days).toHaveCount(count, { timeout: 30_000 });
    expect(unsigned).toEqual([]);
    if (!until) return;

    // a zárt nap száma a listán és a buborékban ugyanaz, a csúcsé is
    await days.last().click();
    await expect(page).toHaveURL(/d=2026-12-12/);
    for (const name of ['Lake', 'Kékes']) {
      const row = panel.locator('.results > li').filter({ hasText: name });
      const value = row.locator('.current .value');
      await expect(value).toHaveText(/^\d+$/);
      await row.locator('.range').click();
      const bubble = page.locator('mj-point-summary');
      await expect(bubble.locator('h2')).toContainText(name);
      await expect(bubble.locator('.ring .value')).toHaveText((await value.textContent())!);
    }
    expect(unsigned).toEqual([]);
  });
