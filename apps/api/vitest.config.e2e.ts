import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Egy Postgres-konténer az összes e2e tesztnek (Testcontainers); a fájlok egymás után futnak,
    // mert mindegyik app induláskor migrál, és a places-teszt cseréli az adatot.
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false,
    hookTimeout: 120_000,
  },
});
