import { type FullConfig, chromium } from '@playwright/test';

/**
 * Az első oldalbetöltéskor a Vite előfordítja a függőségeket és újratölti az oldalt; ez a tesztek
 * 30 s-os keretébe nem fér bele. Itt egyszer, hosszú türelemmel betöltjük a térképet.
 */
export default async function warmUp(config: FullConfig): Promise<void> {
  const { baseURL, channel, launchOptions } = config.projects[0].use;
  const browser = await chromium.launch({ ...launchOptions, channel });
  const page = await browser.newPage();
  await page.goto(baseURL ?? '/', { timeout: 180_000 });
  await page.locator('.map canvas').first().waitFor({ timeout: 180_000 });
  await browser.close();
}
