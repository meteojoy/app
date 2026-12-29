import { sql } from 'drizzle-orm';
import { index, pgTable, primaryKey, real, smallint, text } from 'drizzle-orm/pg-core';

// A helykereső táblái. A `place` a pipeline helylistájának egy sora (`places.csv.gz`), a többi
// belőle számolt keresőtábla, amelyet az import tölt (places-importer.ts). A nevek normalizálva
// vannak (`mj_normalize`: kisbetű, ékezet és írásjel nélkül), és a fontosság meg a hely a
// keresőtáblákban is megvan, hogy a jelöltek rangsorolásához ne kelljen a `place`-hez kapcsolni.

/**
 * A pont nevéhez használt települések és a sugaruk km-ben: ezen belül a pont a településen van. A
 * városrész és a tanya kimarad: a neve kevésbé ismert, mint a közeli városé vagy falué.
 */
export const SETTLEMENT_REACH_KM = { 'place=city': 8, 'place=town': 3, 'place=village': 1.5 };
/** Szó szerint az SQL-ben (nem paraméter), hogy a tervező a részleges indexet választhassa. */
export const isSettlement = sql.raw(
  `kind IN (${Object.keys(SETTLEMENT_REACH_KM)
    .map((kind) => `'${kind}'`)
    .join(', ')})`,
);

/** A csúcs a pont neve, ha ennyi km-en belül van; ugyanennyi az app csúcs-párosítása (ADR-0010). */
export const PEAK_REACH_KM = 0.2;
export const isPeak = sql.raw(`kind IN ('natural=peak', 'natural=volcano')`);

/** Egy hely: település, táj vagy csúcs; az azonosító az OSM-típus betűje és száma (`N123`). */
export const place = pgTable(
  'place',
  {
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
    /** ISO 3166-1 alpha-2, határon álló helynél több, szóközzel; üres nyílt tengeren és nagy tájnál. */
    country: text().notNull().default(''),
    region: text().notNull().default(''),
    regionEn: text().notNull().default(''),
    regionHu: text().notNull().default(''),
  },
  // a ponthoz legközelebbi település és csúcs (`GET /api/places/nearest`)
  (t) => [
    index('place_settlement_lat_lon').on(t.lat, t.lon).where(isSettlement),
    index('place_peak_lat_lon').on(t.lat, t.lon).where(isPeak),
  ],
);

const ranking = {
  importance: real().notNull(),
  lat: real().notNull(),
  lon: real().notNull(),
};

/** A hely minden neve (helyi, angol, magyar, alternatív) normalizálva, a többszavasak szóköz nélkül is. */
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
