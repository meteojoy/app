import { inspect } from 'node:util';
import { sql } from 'drizzle-orm';
import { inject } from 'vitest';
import { connect } from '../src/db/database.js';

const databaseUrl = inject('databaseUrl');

describe.skipIf(!databaseUrl)('a failed query', () => {
  it('names the query and the reason but not the parameters', async () => {
    const db = await connect(databaseUrl);
    const error: unknown = await db
      .execute(sql`SELECT ${'someone@example.com'} FROM missing_table`)
      .then(() => undefined)
      .catch((e: unknown) => e);
    await db.$client.end();

    // `inspect` a naplók formája (Nest, Better Auth), a `String` a saját üzeneteinké
    const logged = `${inspect(error)}\n${String(error)}`;
    expect(logged).toContain('FROM missing_table');
    expect(logged).toContain('does not exist');
    expect(logged).not.toContain('someone@example.com');
  });
});
