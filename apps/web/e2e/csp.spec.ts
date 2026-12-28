import { expect, test } from '@playwright/test';
import { routes } from '../src/app/app.routes';
import {
  ORIGIN,
  expectColoredMap,
  pagesHeaders,
  rewrites,
  servePages,
  serveProduction,
} from './production';

test('the production build renders the map under the Pages security headers', async ({
  context,
  page,
}) => {
  const headers = pagesHeaders();
  expect(headers['Content-Security-Policy']).toContain("script-src 'self'");

  await serveProduction(context);

  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`),
    ),
  );

  await page.goto(`${ORIGIN}/?a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6`);
  await expectColoredMap(page);
  // a fiókgomb az API válaszából jelenik meg: a CSP az API-t is átengedi
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the share card is drawn and shown under the Pages security headers', async ({
  context,
  page,
}) => {
  await serveProduction(context);
  const errors: string[] = [];
  page.on('console', (m) => /security policy/i.test(m.text()) && errors.push(m.text()));
  await page.goto(`${ORIGIN}/?a=hiking&d=2026-12-09&lat=47.5&lon=19.5&z=7&p=47.5,19.3`);
  await page.getByRole('button', { name: 'Share' }).click({ timeout: 30_000 });
  const image = page.getByRole('dialog').getByRole('img');
  await expect(image).toBeVisible({ timeout: 15_000 });
  // a betöltött kép valódi mérete: a CSP a blob: címet is átengedi
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1080);
  expect(errors).toEqual([]);
});

test('every app route is rewritten to the app, so a direct visit does not get the 404 page', () => {
  const paths = routes[0].children?.flatMap(({ path }) => (path ? [`/${path}`] : []));
  expect(rewrites().sort()).toEqual(paths?.sort());
});

test('an unknown address gets a real 404 page that leads to the map', async ({ page }) => {
  await page.route(`${ORIGIN}/**`, (route) => servePages(route, pagesHeaders()));
  const errors: string[] = [];
  page.on('console', (m) => /security policy/i.test(m.text()) && errors.push(m.text()));
  const response = await page.goto(`${ORIGIN}/hu/nowhere`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the map' })).toHaveAttribute('href', '/');
  expect(errors).toEqual([]);
});
