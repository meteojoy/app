import { type Page, expect, test } from '@playwright/test';
import worker from '../worker';

const MAP = 'a=hiking&d=2026-12-09&lat=47.15&lon=19.5&z=6';
const POINT = 'p=47.873,20.008';

interface Sent {
  path: string;
  body: Record<string, unknown>;
}

/** Az API helyett: belépés a 123456 kóddal, az észlelések a memóriában. Visszaadja a kéréseket. */
async function mockApi(page: Page, { signedIn = false } = {}): Promise<Sent[]> {
  const sent: Sent[] = [];
  let user = signedIn ? { id: '1', name: 'Kata', email: 'kata@example.com' } : null;
  let observations: Record<string, unknown>[] = [];
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  );
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/', '');
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    if (request.method() !== 'GET') sent.push({ path, body });
    switch (path) {
      case 'account/methods':
        return route.fulfill({ json: { methods: ['google', 'email'] } });
      case 'places/nearest':
        return route.fulfill({ json: { place: { name: 'Mátraháza' }, within: false } });
      case 'auth/get-session':
        return route.fulfill({ json: user && { user } });
      case 'auth/sign-in/email-otp':
        if (body['otp'] !== '123456') return route.fulfill({ status: 400, json: {} });
        user = { id: '1', name: '', email: String(body['email']) };
        return route.fulfill({ json: { user } });
      case 'auth/delete-user':
      case 'auth/sign-out':
        user = null;
        return route.fulfill({ json: { success: true } });
      case 'observations':
        if (request.method() === 'POST') {
          const saved = { ...body, id: `o${observations.length}`, createdAt: body['end'] };
          observations = [saved, ...observations];
          return route.fulfill({ status: 201, json: saved });
        }
        return route.fulfill({ json: { observations } });
      default:
        if (request.method() === 'DELETE') {
          observations = observations.filter((o) => path !== `observations/${o['id']}`);
          return route.fulfill({ status: 204 });
        }
        return route.fulfill({ json: {} });
    }
  });
  return sent;
}

test('signs in with an emailed code from the header button', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/?${MAP}`);
  await page.getByRole('button', { name: 'Account' }).click({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/account\?/);

  const panel = page.locator('mj-account-page');
  await expect(panel).toContainText(
    'By signing in you accept the terms of use. The privacy notice explains how we handle your data.',
  );
  await expect(panel.getByRole('link', { name: 'terms of use' })).toHaveAttribute(
    'href',
    /^\/terms\?/, // a nyelv és a térkép állása is átmegy az új lapra
  );
  await expect(panel.getByRole('link', { name: 'privacy notice' })).toHaveAttribute(
    'href',
    /^\/privacy\?/,
  );
  await panel.getByRole('textbox', { name: 'Email address' }).fill('kata');
  await panel.getByRole('button', { name: 'Send a sign-in code' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Enter a valid email address.');
  await panel.getByRole('textbox', { name: 'Email address' }).fill('kata@example.com');
  await panel.getByRole('button', { name: 'Send a sign-in code' }).click();

  await panel.getByRole('textbox', { name: 'Six-digit code' }).fill('000000');
  await panel.getByRole('button', { name: 'Sign in' }).click();
  await expect(panel.getByRole('alert')).toContainText('wrong or has expired');
  await panel.getByRole('textbox', { name: 'Six-digit code' }).fill('123456');
  await panel.getByRole('button', { name: 'Sign in' }).click();
  await expect(panel).toContainText('kata@example.com');
  await expect(panel).toContainText('You have no observations yet.');
});

test('a half-filled form and the chosen hour survive the arrival of a new run', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto(`/account?${MAP.replace('2026-12-09', '2026-12-09T12')}`);
  const email = page.getByRole('textbox', { name: 'Email address' });
  await email.fill('kata@example.com', { timeout: 30_000 });

  const published_at = new Date(Date.now() - 5 * 3_600_000).toISOString();
  await page.route('**/free/latest.json', async (route) => {
    const latest = (await (await route.fetch()).json()) as object;
    await route.fulfill({ json: { ...latest, published_at } });
  });
  await page.route('**/free/runs/*/manifest.json', async (route) => {
    const manifest = (await (await route.fetch()).json()) as { run: object };
    await route.fulfill({ json: { ...manifest, run: { ...manifest.run, published_at } } });
  });
  await page.evaluate(() => dispatchEvent(new Event('online'))); // ilyenkor is megnézi, van-e új
  await expect(page.getByText('Updated 5 hours ago')).toBeVisible();
  await expect(email).toHaveValue('kata@example.com');
  await expect(page).toHaveURL(/d=2026-12-09T12/);
});

test('sends an observation for the chosen point, lists it and deletes it', async ({ page }) => {
  const sent = await mockApi(page, { signedIn: true });
  await page.goto(`/?${MAP}&${POINT}`);
  await page.getByRole('link', { name: 'How was the weather here?' }).click({ timeout: 30_000 });
  const panel = page.locator('mj-observe-page');
  await expect(panel.getByRole('combobox', { name: 'Where were you?' })).toHaveValue(
    'Near Mátraháza',
  );
  await expect(panel.getByLabel('Day')).toHaveValue('2026-12-09');
  // 0–24 órás választólista: a böngésző időmezője angolul AM/PM-et írna
  await expect(panel.getByRole('combobox', { name: 'To' }).locator('option:checked')).toHaveText(
    '14:00',
  );
  await panel.getByRole('combobox', { name: 'To' }).selectOption('15:30');

  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Set the needle of the gauge.');
  // a skála tetejéről jobbra húzva a mutató 83-on áll meg, a nyíl onnan egyet visszaléptet
  const slider = panel.getByRole('slider', { name: 'How well did the weather suit you?' });
  await expect(slider).toHaveAttribute('aria-valuetext', 'not set');
  const dial = panel.locator('mj-rating-gauge svg');
  await dial.scrollIntoViewIfNeeded();
  const box = (await dial.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.1);
  await page.mouse.down();
  await expect(slider).toHaveValue('50');
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(slider).toHaveValue('83');
  await slider.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', '82');
  await panel.getByRole('button', { name: 'Fog, in cloud' }).click();
  await panel.getByRole('button', { name: 'Sea of clouds below me' }).click();
  await panel.getByRole('textbox', { name: /Note/ }).fill('Cold but calm');
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.getByRole('status').filter({ hasText: 'Saved, thank you!' })).toBeVisible();
  expect(sent).toEqual([
    {
      path: 'observations',
      body: {
        activity: 'hiking',
        lat: 47.873,
        lon: 20.008,
        place: 'Mátraháza',
        start: '2026-12-09T10:00:00.000Z',
        end: '2026-12-09T15:30:00.000Z',
        rating: 82,
        phenomena: ['fog', 'cloud-sea'],
        note: 'Cold but calm',
      },
    },
  ]);

  await panel.getByRole('link', { name: 'My observations' }).click();
  const list = page.locator('mj-account-page').getByRole('listitem');
  await expect(list).toContainText('Mátraháza · Hiking');
  await expect(list).toContainText('82/100');
  page.once('dialog', (dialog) => dialog.accept());
  await list.getByRole('button', { name: /^Delete the observation/ }).click();
  await expect(list).toHaveText('You have no observations yet.');
});

test('the place of an observation can be searched, without touching the map', async ({ page }) => {
  const sent = await mockApi(page, { signedIn: true });
  const place = { id: 1, name: 'Kékes', detail: 'Heves', lat: 47.8726, lon: 20.0086 };
  await page.route('**/api/places/search?*', (route) =>
    route.fulfill({ json: { places: [place] } }),
  );
  await page.goto(`/observe?${MAP}`);
  const panel = page.locator('mj-observe-page');
  const search = panel.getByRole('combobox', { name: 'Where were you?' });
  await expect(search).toHaveValue('', { timeout: 30_000 });
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.getByRole('alert')).toHaveText('First choose where you were.');

  await search.fill('kekes');
  await search.press('Enter'); // a találatok előtt: nem küldheti be az űrlapot
  await panel.getByRole('option', { name: 'Kékes' }).click();
  await expect(search).toHaveValue('Kékes');
  await panel.getByRole('slider').press('ArrowRight');
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(panel.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.body).toMatchObject({ place: 'Kékes', lat: 47.8726, lon: 20.0086, rating: 51 });
});

test('asks before deleting the account, then signs out', async ({ page }) => {
  const sent = await mockApi(page, { signedIn: true });
  await page.goto(`/account?${MAP}`);
  const panel = page.locator('mj-account-page');
  const remove = panel.getByRole('button', { name: 'Delete account' });
  page.once('dialog', (dialog) => dialog.dismiss());
  await remove.click({ timeout: 30_000 });
  expect(sent).toEqual([]);
  page.once('dialog', (dialog) => dialog.accept());
  await remove.click();
  await expect(panel.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  expect(sent.map((s) => s.path)).toEqual(['auth/delete-user']);
});

test('the Pages worker passes API calls on and leaves redirects to the browser', async () => {
  const original = globalThis.fetch;
  const calls: { url: string; method: string; cookie: string | null; redirect?: string }[] = [];
  globalThis.fetch = (input, init) => {
    const request = input as Request;
    const { url, method, headers } = request;
    calls.push({ url, method, cookie: headers.get('cookie'), redirect: init?.redirect });
    return Promise.resolve(new Response('ok'));
  };
  try {
    await worker.fetch(
      new Request('https://meteojoy.pages.dev/api/auth/callback/google?code=1&state=2', {
        headers: { cookie: 'a=b' },
      }),
      { ASSETS: { fetch: () => Promise.reject(new Error('not an asset')) } },
    );
  } finally {
    globalThis.fetch = original;
  }
  expect(calls).toEqual([
    {
      url: 'https://api.meteojoy.com/api/auth/callback/google?code=1&state=2',
      method: 'GET',
      cookie: 'a=b',
      redirect: 'manual',
    },
  ]);
});
