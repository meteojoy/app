import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Üres, ha helyben nincs Docker: ilyenkor az adatbázisos tesztek kimaradnak (a CI-ben nem). */
    databaseUrl: string;
  }
}

/** Ugyanaz az image, mint a szerveren (infra/compose.yml). */
const IMAGE = 'postgres:18-alpine';

export default async function setup(project: TestProject): Promise<(() => Promise<void>) | void> {
  let container: StartedPostgreSqlContainer;
  try {
    container = await new PostgreSqlContainer(IMAGE).start();
  } catch (error) {
    if (process.env.CI) throw error;
    console.warn(`\nDocker is not available, skipping the database tests: ${String(error)}\n`);
    project.provide('databaseUrl', '');
    return;
  }
  project.provide('databaseUrl', container.getConnectionUri());
  return async () => {
    await container.stop();
  };
}
