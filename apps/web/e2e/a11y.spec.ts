import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

/**
 * Akadálymentesség: az axe WCAG 2.2 A és AA szabályai minden panelen, világos asztali és sötét
 * telefonos nézetben. A térkép vásznát nem látja; az üvegfelületek kontrasztját csak részben.
 */
const MAP = 'a=hiking&d=2026-12-09&lat=47.873&lon=20.008&z=7';
const POINT = `${MAP}&p=47.873,20.008`;
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** Szabályonként az elemek, amelyekre szándékosan nem áll. */
const EXCEPTIONS: Record<string, string> = {
  // a napok gombja rövidít („Wed 9”), a neve teljes („Wednesday, December 9”): így jó felolvasva
  'label-content-name-mismatch': '.days button',
  // a közeli hegyvidékek jelölői a térképen fedhetik egymást; a listából mind elérhető
  'target-size': '.mj-trip-marker',
};

/** [név, URL, az elem, amelynek a megjelenése után kész a nézet, belépve-e] */
const VIEWS: [string, string, string, boolean?][] = [
  ['the map', `/?${MAP}`, '.dock .bottom'],
  ['a point', `/?${POINT}`, 'mj-point-summary h2'],
  ['the scientific details', `/?${POINT}&m=sci`, 'mj-breakdown'],
  ['the nearby ranges', `/nearby?${MAP}&o=47.5,19.04`, 'mj-nearby-page .results .name'],
  ['the favourites', `/favorites?${MAP}`, 'mj-favorites-page .results .name'],
  ['the trips', `/trips?${MAP}`, 'mj-trips-page h2'],
  ['the extremes', `/extremes?${MAP}&c=HU`, 'mj-extremes-page .record'],
  ['the sign-in', `/account?${MAP}`, 'mj-sign-in input[type=email]'],
  ['the account', `/account?${MAP}`, 'mj-account-page li', true],
  ['the observation form', `/observe?${POINT}`, 'mj-observe-page textarea', true],
  ['the terms', `/terms?${MAP}#sources`, 'mj-legal-page h3'],
];

const OBSERVATION = {
  id: '1',
  activity: 'hiking',
  lat: 47.873,
  lon: 20.008,
  place: 'Mátraháza',
  start: '2026-12-08T09:00:00Z',
  end: '2026-12-08T13:00:00Z',
  rating: 82,
  phenomena: ['sun', 'wind'],
  note: 'Clear above the fog',
  createdAt: '2026-12-08T14:00:00Z',
};

async function mock(page: Page, signedIn: boolean): Promise<void> {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  const user = { id: '1', name: 'Kata', email: 'kata@example.com' };
  const answers: Record<string, unknown> = {
    'account/methods': { methods: ['google', 'email'] },
    'places/nearest': { place: { name: 'Mátraháza' }, within: false },
    'auth/get-session': signedIn ? { user } : null,
    observations: { observations: [OBSERVATION] },
  };
  await page.addInitScript(() => {
    const places = [{ lat: 47.873, lon: 20.008, name: 'Kékes', elevation: 1014 }];
    localStorage.setItem('mj-favorites', JSON.stringify(places));
  });
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/', '');
    return route.fulfill({ json: answers[path] ?? null });
  });
}

const MODES = {
  'light desktop': { width: 1280, height: 900, colorScheme: 'light' },
  'dark phone': { width: 375, height: 750, colorScheme: 'dark' },
} as const;

async function violations(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  const found: string[] = [];
  for (const { id, nodes } of violations) {
    for (const { target, failureSummary } of nodes) {
      // várakozás nélkül: ha az elem közben megváltozott, a hívó újrapróbálja
      const excused = await page.evaluate(
        ([at, selector]) => !!selector && !!document.querySelector(at)?.matches(selector),
        [String(target[0]), EXCEPTIONS[id] ?? ''] as const,
      );
      if (!excused) found.push(`${id}: ${String(target[0])} – ${failureSummary ?? ''}`);
    }
  }
  return found;
}

test('the open menu passes the WCAG rules', async ({ page }) => {
  await mock(page, false);
  await page.goto(`/?${MAP}`);
  await expect(page.locator('.attribution')).toContainText('ECMWF', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.locator('.menu')).toBeVisible();
  await expect.poll(() => violations(page), { timeout: 15_000 }).toEqual([]);
});

for (const [name, url, ready, signedIn = false] of VIEWS) {
  test(`${name} passes the WCAG rules on a desktop and a phone`, async ({ page }) => {
    test.slow(); // több nézet, mindegyikben egy teljes axe-kör
    await mock(page, signedIn);
    await page.clock.setFixedTime('2026-12-09T10:00:00Z');
    await page.goto(url);
    await expect(page.locator(ready).first()).toBeVisible({ timeout: 30_000 });
    // az idősáv a futás adatával kész; enélkül egy félkész oldalt mérnénk
    await expect(page.locator('.attribution')).toContainText('ECMWF', { timeout: 30_000 });
    // egy betöltés a két nézethez: a térkép felépítése a teszt leglassabb része
    for (const [mode, { width, height, colorScheme }] of Object.entries(MODES)) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      await expect(page.locator(ready).first()).toBeVisible();
      // újrapróbálva: átméretezés után az app csak pár képkockával később rendezi át a paneleket
      await expect.poll(() => violations(page), { message: mode, timeout: 15_000 }).toEqual([]);
    }
  });
}
