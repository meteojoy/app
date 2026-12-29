import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { PoolClient } from 'pg';
import { from as copyFrom } from 'pg-copy-streams';
import type { Database } from '../db/database.js';

/** Ennél nagyobb arányú csökkenésnél az import nem cserél (hiányos letöltés vagy forrás). */
export const MIN_SHARE = 0.8;

export interface ImportResult {
  places: number;
  names: number;
  words: number;
  vocab: number;
}

// A pipeline `places.csv.gz` oszlopai (pipeline: places.py, OUTPUT_FIELDS); a `HEADER MATCH`
// miatt a COPY elutasítja a más fejlécű fájlt.
const STAGING = `CREATE TEMP TABLE place_import (
  id text, kind text, name text, name_en text, name_hu text, lat real, lon real,
  importance real, country text, region text, region_en text, region_hu text,
  aliases text
) ON COMMIT DROP`;

/** Egy hely minden neve; az alternatív nevek (OSM `alt_name`) pontosvesszővel elválasztva jönnek. */
const EVERY_NAME = `place_import p CROSS JOIN LATERAL
  unnest(ARRAY[p.name, p.name_en, p.name_hu] || string_to_array(p.aliases, ';')) AS n`;

const REPLACE = [
  'DELETE FROM place_vocab',
  'DELETE FROM place_word',
  'DELETE FROM place_name',
  'DELETE FROM place',
  `INSERT INTO place (id, kind, name, name_en, name_hu, lat, lon, importance,
     country, region, region_en, region_hu)
   SELECT id, kind, name, coalesce(name_en, ''), coalesce(name_hu, ''), lat, lon, importance,
     coalesce(country, ''), coalesce(region, ''), coalesce(region_en, ''), coalesce(region_hu, '')
   FROM place_import`,
  // minden név normalizálva, a többszavasak szóköz nélkül is („dobogoko” → Dobogó-kő)
  `WITH names AS (
     SELECT DISTINCT p.id, mj_normalize(n) AS name
     FROM ${EVERY_NAME}
     WHERE n <> ''
   ), variants AS (
     SELECT id, name FROM names WHERE name <> ''
     UNION SELECT id, replace(name, ' ', '') FROM names WHERE position(' ' IN name) > 0
   )
   INSERT INTO place_name (place_id, name, importance, lat, lon)
   SELECT v.id, v.name, p.importance, p.lat, p.lon FROM variants v JOIN place p ON p.id = v.id`,
  // a szószám az eredeti nevekből (a szóköz nélküli változat egy szónak látszana)
  `WITH name_words AS (
     SELECT p.id, min(array_length(string_to_array(mj_normalize(n), ' '), 1)) AS words
     FROM ${EVERY_NAME}
     WHERE mj_normalize(n) <> ''
     GROUP BY p.id
   )
   INSERT INTO place_word (place_id, word, importance, lat, lon, name_words)
   SELECT DISTINCT n.place_id, w, n.importance, n.lat, n.lon, c.words
   FROM place_name n
     JOIN name_words c ON c.id = n.place_id
     CROSS JOIN LATERAL regexp_split_to_table(n.name, ' ') AS w
   WHERE length(w) >= 3`,
  `INSERT INTO place_vocab (word, first, len)
   SELECT word, left(word, 1), length(word) FROM place_word GROUP BY word`,
];

/**
 * A pipeline helylistájának betöltése (évente, `node dist/import-places.js <url|fájl>`). Egy
 * tranzakcióban cseréli a táblákat: a keresés közben a régi adatot látja, hiba esetén az marad.
 */
@Injectable()
export class PlacesImporter {
  private readonly logger = new Logger(PlacesImporter.name);

  constructor(@InjectDrizzle() private readonly db: Database) {}

  async run(source: string, { force = false } = {}): Promise<ImportResult> {
    const client = await this.db.$client.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL statement_timeout = 0');
      await client.query(STAGING);
      await pipeline(
        await open(source),
        createGunzip(),
        client.query(copyFrom('COPY place_import FROM STDIN WITH (FORMAT csv, HEADER MATCH)')),
      );
      const incoming = await count(client, 'place_import');
      const current = await count(client, 'place');
      if (incoming === 0 || (!force && incoming < current * MIN_SHARE)) {
        throw new Error(
          `${source} has ${incoming} places, ${current} are loaded: refusing to replace them ` +
            `(more than ${Math.round((1 - MIN_SHARE) * 100)}% fewer); use --force if intended`,
        );
      }
      for (const statement of REPLACE) await client.query(statement);
      const result: ImportResult = {
        places: await count(client, 'place'),
        names: await count(client, 'place_name'),
        words: await count(client, 'place_word'),
        vocab: await count(client, 'place_vocab'),
      };
      await client.query('COMMIT');
      this.logger.log(
        `${result.places} places, ${result.names} names, ${result.words} words, ` +
          `${result.vocab} distinct words from ${source}`,
      );
      await vacuum(client).catch((error: unknown) =>
        this.logger.warn(`VACUUM ANALYZE failed after the import: ${String(error)}`),
      );
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}

/** A törölt sorok helye és a tervező statisztikái; tranzakción kívül fut. */
async function vacuum(client: PoolClient): Promise<void> {
  await client.query('SET statement_timeout = 0');
  try {
    await client.query('VACUUM ANALYZE place, place_name, place_word, place_vocab');
  } finally {
    await client.query('RESET statement_timeout');
  }
}

async function open(source: string): Promise<Readable> {
  if (!/^https?:\/\//.test(source)) return createReadStream(source);
  const response = await fetch(source);
  if (!response.ok || !response.body) {
    throw new Error(`GET ${source}: ${response.status} ${response.statusText}`);
  }
  return Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
}

async function count(client: PoolClient, table: string): Promise<number> {
  const { rows } = await client.query<{ n: string }>(`SELECT count(*) AS n FROM ${table}`);
  return Number(rows[0]?.n ?? 0);
}
