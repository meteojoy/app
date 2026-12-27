import { index, pgTable, primaryKey, real, smallint, text } from 'drizzle-orm/pg-core';

// A helykereső táblái. A `place` a pipeline helylistájának egy sora (`places.csv.gz`), a többi
// belőle számolt keresőtábla, amelyet az import tölt (places-importer.ts). A nevek normalizálva
// vannak (`mj_normalize`: kisbetű, ékezet és írásjel nélkül), és a fontosság meg a hely a
// keresőtáblákban is megvan, hogy a jelöltek rangsorolásához ne kelljen a `place`-hez kapcsolni.

/** Egy hely: település, táj vagy csúcs; az azonosító az OSM-típus betűje és száma (`N123`). */
export const place = pgTable('place', {
  id: text().primaryKey(),
  /** OSM `kulcs=érték`, pl. `natural=peak`. */
  kind: text().notNull(),
  name: text().notNull(),
  nameEn: text().notNull().default(''),
  nameHu: text().notNull().default(''),
  lat: real().notNull(),
  lon: real().notNull(),
  /** 0–1: fajta, Wikipedia-népszerűség és méret (pipeline: places.py). */
  importance: real().notNull(),
  /** ISO 3166-1 alpha-2; üres, ha a hely egyik országban sincs (nyílt tenger). */
  country: text().notNull().default(''),
  region: text().notNull().default(''),
  regionEn: text().notNull().default(''),
  regionHu: text().notNull().default(''),
});

const ranking = {
  importance: real().notNull(),
  lat: real().notNull(),
  lon: real().notNull(),
};

/** A hely minden neve (helyi, angol, magyar) normalizálva, a többszavasak szóköz nélkül is. */
export const placeName = pgTable(
  'place_name',
  {
    placeId: text()
      .notNull()
      .references(() => place.id),
    name: text().notNull(),
    ...ranking,
  },
  (t) => [
    primaryKey({ columns: [t.placeId, t.name] }),
    // elgépelés és szórészlet (`word_similarity`)
    index('place_name_trgm').using('gin', t.name.op('gin_trgm_ops')),
    // előtag (`LIKE 'bud%'`)
    index('place_name_prefix').on(t.name.op('text_pattern_ops')),
  ],
);

/** A nevek szavai (legalább 3 betű): a név belsejében kezdődő szó is előtagként találjon. */
export const placeWord = pgTable(
  'place_word',
  {
    placeId: text()
      .notNull()
      .references(() => place.id),
    word: text().notNull(),
    ...ranking,
    /**
     * A hely legrövidebb nevének szószáma: a többszavas keresésnél a név lefedettségéhez
     * („matra hegyseg”: a Mátra neve teljesen egyezik, a Budai-hegységé félig).
     */
    nameWords: smallint().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.placeId, t.word] }),
    index('place_word_prefix').on(t.word.op('text_pattern_ops')),
  ],
);

/**
 * A szavak szótára az elgépelés-tűréshez: a rövid szavak felcserélt betűit a trigram nem találja
 * („kkees” → „kekes”), ezért az azonos betűvel kezdődő, hasonló hosszú szavakat
 * szerkesztési távolsággal nézzük meg.
 */
export const placeVocab = pgTable(
  'place_vocab',
  {
    word: text().primaryKey(),
    first: text().notNull(),
    len: smallint().notNull(),
  },
  (t) => [index('place_vocab_first_len').on(t.first, t.len)],
);
