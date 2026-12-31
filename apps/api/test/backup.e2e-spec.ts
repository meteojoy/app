import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { inject } from 'vitest';
import { user } from '../src/accounts/accounts.schema.js';
import { connect, type Database } from '../src/db/database.js';
import { observation } from '../src/observations/observations.schema.js';
import { place } from '../src/places/places.schema.js';
import { PlacesImporter } from '../src/places/places-importer.js';
import { createApp } from './app.js';

/**
 * A napi mentés és a visszaállítás (docs/runbooks/visszaallitas.md) a szerver valódi szkriptjeivel,
 * két Postgres-konténerben. A szkriptek a konténerben futnak: a `docker` itt magát a parancsot
 * futtatja, a `curl` pedig az R2 helyett fájlba menti a feltöltést.
 */
const script = (name: string) =>
  readFileSync(new URL(`../../../infra/${name}`, import.meta.url), 'utf8');
const DUMP = '/tmp/uploaded.dump';
const FILES = [
  { target: '/opt/meteojoy/backup.sh', content: script('backup.sh') },
  { target: '/opt/meteojoy/restore.sh', content: script('restore.sh') },
  {
    target: '/opt/meteojoy/.env',
    content:
      'MAIL_FROM=MeteoJoy <login@example.com>\n' +
      'BACKUP_URL=https://r2.example/backup\nBACKUP_ACCESS_KEY_ID=key\nBACKUP_SECRET_ACCESS_KEY=secret\n',
  },
  {
    // docker compose exec -T db-prod PARANCS…; a kimenet csövön jön, mint a valódinál
    target: '/usr/local/bin/docker',
    content:
      '#!/bin/bash\nset -o pipefail\n' +
      '[ "$2" = exec ] || { echo "$2" >> /tmp/compose.log; exit 0; }\nshift 4\n"$@" | cat\n',
  },
  {
    target: '/usr/local/bin/curl',
    content: `#!/bin/sh\nwhile [ "$1" != --upload-file ]; do shift; done\ncp "$2" ${DUMP}\n`,
  },
].map((file) => ({ ...file, mode: 0o755 }));

/** Mint a szerveren (infra/compose.yml): `meteojoy` felhasználó és adatbázis. */
const server = () =>
  new PostgreSqlContainer('postgres:18-alpine')
    .withUsername('meteojoy')
    .withDatabase('meteojoy')
    .withCopyContentToContainer(FILES)
    .start();

const START = new Date('2026-12-28T09:00:00Z');
const PERSON = { id: 'u1', email: 'kati@example.com', name: 'Kati Őrségi' };
const SEEN = {
  userId: PERSON.id,
  activity: 'hiking',
  lat: 47.873,
  lon: 20.008,
  place: 'Kékes',
  startsAt: START,
  endsAt: new Date(START.getTime() + 3_600_000),
  rating: 72,
  phenomena: ['sun' as const],
  note: 'Jó idő volt',
};

// konténerek, importok és mentések egy tesztben: terhelt gépen az alap 5 s kevés
describe.skipIf(!inject('databaseUrl'))('backup', { timeout: 60_000 }, () => {
  let old: StartedPostgreSqlContainer;
  let fresh: StartedPostgreSqlContainer;
  let dir: string;
  let places: string;

  const run = (on: StartedPostgreSqlContainer, line: string) => on.exec(['bash', '-c', line]);
  /** Az adatbázis egy kapcsolattal, amely a végén lezárul (a visszaállítás alatt nem lehet nyitva). */
  async function within<T>(on: StartedPostgreSqlContainer, work: (db: Database) => Promise<T>) {
    const db = await connect(on.getConnectionUri());
    try {
      return await work(db);
    } finally {
      await db.$client.end();
    }
  }
  const people = (db: Database) =>
    Promise.all([db.select().from(user), db.select().from(observation)]);
  const databases = (db: Database) =>
    db
      .execute<{ name: string }>(
        sql`SELECT datname AS name FROM pg_database WHERE datname LIKE 'meteojoy%' ORDER BY 1`,
      )
      .then(({ rows }) => rows.map((row) => row.name));

  beforeAll(async () => {
    [old, fresh] = await Promise.all([server(), server()]);
    dir = mkdtempSync(join(tmpdir(), 'backup-'));
    places = join(dir, 'places.csv.gz');
    writeFileSync(
      places,
      gzipSync(readFileSync(new URL('./fixtures/places.csv', import.meta.url))),
    );
  });

  afterAll(async () => {
    await Promise.all([old?.stop(), fresh?.stop()]);
    rmSync(dir, { recursive: true, force: true });
  });

  it('brings the accounts and the observations back to a new server', async () => {
    const before = await createApp(old.getConnectionUri());
    await before.get(PlacesImporter).run(places);
    await before.close();
    const saved = await within(old, async (db) => {
      expect(await db.$count(place)).toBeGreaterThan(100);
      await db.insert(user).values(PERSON);
      await db.insert(observation).values(SEEN);
      return people(db);
    });
    expect(saved).toMatchObject([[PERSON], [SEEN]]);

    const backup = await run(old, '/opt/meteojoy/backup.sh');
    expect(backup.output).toMatch(/^Uploaded prod\/.+\.dump \(\d+ bytes\)/m);
    const { stdout } = await run(old, `base64 ${DUMP}`);

    // az új szerveren a mentésnél újabb séma van: egy tábla, amely a felhasználókra hivatkozik
    await within(fresh, (db) =>
      db.execute(sql`CREATE TABLE newer (user_id text REFERENCES "user" (id))`),
    );
    await fresh.copyContentToContainer([{ content: Buffer.from(stdout, 'base64'), target: DUMP }]);
    // egy nyitva felejtett kapcsolat nem akaszthatja meg
    const restore = await run(
      fresh,
      `psql -U meteojoy -c 'SELECT pg_sleep(50)' & sleep 1; /opt/meteojoy/restore.sh ${DUMP}`,
    );
    expect(restore.output).toContain('Restored.');

    await within(fresh, async (db) => {
      expect(await people(db)).toEqual(saved);
      expect(await db.$count(place)).toBe(0); // a helylista a mentésből kimarad
      expect(await databases(db)).toEqual(['meteojoy', expect.stringMatching(/^meteojoy_before_/)]);
    });
    const after = await createApp(fresh.getConnectionUri());
    await after.get(PlacesImporter).run(places);
    const found = await request(after.getHttpServer())
      .get('/api/places/search?q=kkees')
      .expect(200);
    expect(found.body.places[0]).toMatchObject({ name: 'Kékes' });
    await after.close();
  });

  it('goes back and starts the API again when a step between the two databases fails', async () => {
    const now = await within(old, people);
    // a CREATE DATABASE a template1-et másolja, ami nyitott kapcsolat mellett nem megy;
    // a `wait` kell: az árván maradt psql végét a Postgres (a konténer első folyamata) hibának venné
    const { exitCode, output } = await run(
      old,
      `rm -f /tmp/compose.log; psql -U meteojoy -d template1 -c 'SELECT pg_sleep(50)' & sleep 1
       /opt/meteojoy/restore.sh ${DUMP}; code=$?; cat /tmp/compose.log; kill %1; wait; exit $code`,
    );
    expect(exitCode).not.toBe(0);
    expect(output).toMatch(/stop\s+up\s/);
    await within(old, async (db) => {
      expect(await people(db)).toEqual(now);
      expect(await databases(db)).toEqual(['meteojoy']);
    });
  });

  it('keeps the current database when the file is not a usable backup', async () => {
    const now = await within(old, people);
    // nem mentés; és egy félbeszakadt letöltés, amelynek a tartalomjegyzéke még olvasható
    await run(old, `echo nonsense > /tmp/bad; head -c -200 ${DUMP} > /tmp/cut`);
    for (const file of ['/tmp/bad', '/tmp/cut', '/tmp/missing']) {
      const { exitCode } = await run(old, `/opt/meteojoy/restore.sh ${file}`);
      expect(exitCode, file).not.toBe(0);
      await within(old, async (db) => {
        expect(await people(db), file).toEqual(now);
        expect(await databases(db), file).toEqual(['meteojoy']);
      });
    }
  });
});
