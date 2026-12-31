import type { Page } from '@playwright/test';

/**
 * Az API helyett, hogy a teszt ne függjön futó API-tól: a pontnak nincs neve, a fiókok ki vannak
 * kapcsolva. A teszt a saját, később felvett `page.route`-jával bármelyiket felülírhatja.
 */
export async function stubApi(page: Page): Promise<void> {
  await page.route('**/api/places/nearest?*', (route) =>
    route.fulfill({ json: { place: null, within: false } }),
  );
  await page.route('**/api/account/methods', (route) =>
    route.fulfill({ json: { methods: [], premium: false } }),
  );
}
