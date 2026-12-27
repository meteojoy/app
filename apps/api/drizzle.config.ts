import { defineConfig } from 'drizzle-kit';

// Csak a migrációk generálásához kell (`pnpm --filter api db:generate`); az API induláskor maga
// futtatja őket (src/db/database.ts).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/**/*.schema.ts',
  out: './drizzle',
  casing: 'snake_case',
});
