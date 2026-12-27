import { fileURLToPath } from 'node:url';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

export type Database = NodePgDatabase & { $client: Pool };

/** A migrációk (`drizzle-kit generate`): a forrásból és a buildből is két szinttel feljebb. */
const MIGRATIONS = fileURLToPath(new URL('../../drizzle', import.meta.url));

/**
 * Kapcsolat és migrálás. Környezetenként egy API-példány fut (infra/compose.yml), ezért az
 * induláskori migrálás nem ütközik; az import (`import-places`) is ezen megy át.
 *
 * Egy lekérdezés legfeljebb 5 s-ig futhat, hogy egy elszabadult kérés ne fogja meg a kis gépet;
 * a hosszú munka (az import) a saját tranzakciójában kikapcsolja.
 */
export async function connect(url: string): Promise<Database> {
  const pool = new Pool({
    connectionString: url,
    max: 10,
    statement_timeout: 5000,
    application_name: 'meteojoy-api',
  });
  const db = drizzle({ client: pool, casing: 'snake_case' });
  try {
    await migrate(db, { migrationsFolder: MIGRATIONS });
  } catch (error) {
    await pool.end();
    throw error;
  }
  return db;
}

export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return url;
}
