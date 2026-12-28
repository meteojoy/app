import { defineConfig } from '@playwright/test';

// a `PW_PORT` kell, ha a 4321-en másik munkapéldány szervere fut (különben azt tesztelné)
const port = Number(process.env['PW_PORT'] ?? 4321);
const ci = !!process.env['CI'];

/**
 * E2E: a fejlesztői szerver a `sample-run` adatával. A böngésző WebGL-je SwiftShaderen (CPU) fut,
 * így a térkép képe gépfüggetlen; helyben `PW_CHANNEL=msedge` vagy `chrome` a letöltés helyett.
 */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/warm-up.ts',
  // közös alapkép minden platformnak: a térkép-vászon nem függ a betűtípusoktól
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  fullyParallel: true,
  workers: 2, // a WebGL CPU-n fut, több párhuzamos böngésző csak lassít
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1280, height: 900 },
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    channel: process.env['PW_CHANNEL'],
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: `pnpm exec ng serve --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !ci,
    timeout: 180_000,
  },
});
