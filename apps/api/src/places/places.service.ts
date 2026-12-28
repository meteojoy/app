import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type {
  Place,
  PlaceNearestQuery,
  PlaceNearestResponse,
  PlaceSearchQuery,
} from '@meteojoy/contracts';
import { type SQL, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { type PlaceRow, presentPlace, type SearchText, searchText } from './place-text.js';
import { isPeak, isSettlement, PEAK_REACH_KM, SETTLEMENT_REACH_KM } from './places.schema.js';

export const SEARCH_LIMIT = 8;

/**
 * A rangsor: szöveges egyezés + 0,6 × fontosság + 0,25 × közelség, ahol a közelség a térkép
 * közepétől mért távolsággal exponenciálisan csökken (300 km-en 1/e). Az egyezés 0–1,3:
 *
 * - előtag (`bud` → Budapest): 1; a teljes név egyezése legfeljebb 0,3-del több, de rövid
 *   szövegnél kevesebb, hogy egy apró falu („Bud”) ne előzze meg Budapestet;
 * - a név egy belső szavának előtagja (`garda` → Lago di Garda): 0,95;
 * - több szónál 0,95 × a keresett szavak lefedettsége × (0,5 + 0,5 × a név lefedettsége). A
 *   keresett szavak lefedettsége az egyező szavak súlyának aránya, a szó súlya
 *   1 / ln(e + előfordulás): a gyakori szó (tető, Switzerland) keveset ér, a sehol nem szereplő
 *   1-et. A név lefedettsége az egyező szavak száma a hely legrövidebb nevének szószámához képest
 *   (`kekes teto` → Kékes 0,68; `matra hegyseg` → a Mátra előbb, mint a Budai-hegység);
 * - trigram (elgépelés egy szóban, `balatno` → Balaton): a `word_similarity`, 0,6 fölött; több
 *   szóra nem fut, mert a GIN-keresés ott 50–80 ms, és a szavakat a szócsatorna már megtalálja;
 * - szótár (felcserélt betű rövid szóban, `kkees` → Kékes): 1 − távolság / hossz.
 *
 * A súlyok a valódi helylistán, a `test/places.golden.ts` kereséseivel hangolva (2026-12-27).
 */
const SCORE = { importance: 0.6, proximity: 0.25, proximityKm: 300, exactBonus: 0.3 };
/**
 * Ennyi szó kezdetétől a keresett szöveg gyakori („mont”, „bala”): ilyenkor az első nyolc találat a
 * pontos kezdetekből jön, az elgépelés-csatornák viszont több tízezer nevet mérnének össze (egy magon
 * 200 ms). Ezért csak a ritkább szövegre futnak.
 */
const COMMON_PREFIX = 1000;
const KM_PER_DEGREE = 111.2;
const NEAREST_KM = 30;

@Injectable()
export class PlacesService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async search(query: PlaceSearchQuery): Promise<Place[]> {
    const normalized = await this.db.execute<{ q: string | null }>(
      sql`SELECT mj_normalize(${query.q}) AS q`,
    );
    const q = normalized.rows[0]?.q ?? '';
    if (Array.from(q).length < 2) return [];
    const rows = await this.db.execute<PlaceRow>(rankedPlaces(searchText(q), query));
    return rows.rows.map((row) => presentPlace(row, query.lang));
  }

  /**
   * A csúcs, ha a pont azon van; különben a települése vagy a legközelebbi. A távolságból a település
   * sugara levonódik: Budapest szélén Budapest az eredmény, nem a közelebbi szomszéd falu, a Kékes
   * oldalában viszont Parádsasvár, nem a 27 km-re lévő Eger.
   */
  async nearest(query: PlaceNearestQuery): Promise<PlaceNearestResponse> {
    const settlementReach = sql.join(
      Object.entries(SETTLEMENT_REACH_KM).map(
        ([kind, km]) => sql`WHEN kind = ${kind} THEN ${km}::real`,
      ),
      sql` `,
    );
    const row =
      (await this.closest(query, PEAK_REACH_KM, isPeak, sql`${PEAK_REACH_KM}::real`)) ??
      (await this.closest(query, NEAREST_KM, isSettlement, sql`CASE ${settlementReach} END`));
    return row
      ? { place: presentPlace(row, query.lang), within: row.beyond <= 0 }
      : { place: null, within: false };
  }

  /** A `kind` feltétel legközelebbi helye egy `km` sugarú dobozban; `beyond`: a `reach`-en túli km. */
  private async closest(
    { lat, lon }: PlaceNearestQuery,
    km: number,
    kind: SQL,
    reach: SQL,
  ): Promise<(PlaceRow & { beyond: number }) | undefined> {
    const kmPerLonDegree = KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
    const dLat = km / KM_PER_DEGREE;
    const dLon = Math.min(km / kmPerLonDegree, 360); // a sarkoknál a teljes kör
    const { rows } = await this.db.execute<PlaceRow & { beyond: number }>(sql`
      SELECT id, kind, name, name_en, name_hu, lat, lon, country, region, region_en, region_hu,
        sqrt(((lat - ${lat}) * ${KM_PER_DEGREE})^2 + ((lon - ${lon}) * ${kmPerLonDegree})^2)
          - ${reach} AS beyond
      FROM place
      WHERE ${kind}
        AND lat BETWEEN ${lat - dLat} AND ${lat + dLat}
        AND lon BETWEEN ${lon - dLon} AND ${lon + dLon}
      ORDER BY beyond, id LIMIT 1`);
    return rows[0];
  }
}

/** A jelöltcsatornák egyesítése, pontozás, a legjobb `SEARCH_LIMIT` hely. */
function rankedPlaces(text: SearchText, { lat, lon }: PlaceSearchQuery): SQL {
  const { q, singleWord, words, partialLastWord, variants, maxDistance } = text;
  const length = Array.from(q).length; // kódpontok, mint a Postgres `length()`
  const prefix = `${q}%`; // a normalizált szövegben nincs `%` és `_`
  const exact = 1 + SCORE.exactBonus * Math.min(1, (length - 2) / 4);

  const rare = sql`(SELECT count(*) FROM (
      SELECT FROM place_word WHERE word LIKE ${prefix} LIMIT ${COMMON_PREFIX}
    ) common) < ${COMMON_PREFIX}`;

  const channels: SQL[] = [
    sql`SELECT place_id, CASE WHEN name = ${q} THEN ${exact}::real ELSE 1 END AS text,
          importance, lat, lon
        FROM place_name WHERE name LIKE ${prefix}`,
  ];
  if (singleWord && length >= 3) {
    channels.push(sql`SELECT place_id, 0.95 AS text, importance, lat, lon
      FROM place_word WHERE word LIKE ${prefix}`);
  }
  if (words.length) {
    const matches = sql.join(
      words.map(
        (word, i) => sql`SELECT place_id, ${i}::int AS w, importance, lat, lon, name_words,
            count(*) OVER () AS df
          FROM place_word WHERE word LIKE ${`${word}%`}`,
      ),
      sql` UNION ALL `,
    );
    channels.push(sql`(
      WITH m AS (${matches}),
      weights AS (SELECT w, 1 / ln(exp(1) + max(df)) AS weight FROM m GROUP BY w),
      total AS (
        SELECT sum(weight) + (${words.length} - count(*)) + ${partialLastWord ? 1 : 0} * avg(weight)
          AS weight
        FROM weights
      )
      SELECT d.place_id,
        0.95 * sum(weights.weight) / (SELECT weight FROM total)
          * (0.5 + 0.5 * least(1, count(*)::real / max(d.name_words))) AS text,
        max(d.importance) AS importance, max(d.lat) AS lat, max(d.lon) AS lon
      FROM (SELECT DISTINCT place_id, w, importance, lat, lon, name_words FROM m) d
        JOIN weights USING (w)
      GROUP BY d.place_id
    )`);
  }
  if (singleWord && length >= 4) {
    // `<%`: word_similarity ≥ pg_trgm.word_similarity_threshold (alapból 0,6), GIN-indexszel
    channels.push(sql`SELECT place_id,
        greatest(word_similarity(${q}, name), strict_word_similarity(${q}, name)) AS text,
        importance, lat, lon
      FROM place_name WHERE ${rare} AND ${q} <% name`);
  }
  if (variants.length) {
    const candidates = sql.join(
      variants.map((v) => sql`${v}`),
      sql`, `,
    );
    // A szótárból az azonos betűvel kezdődő, ±1 hosszú szavak. Ami egy változattól legfeljebb
    // d − 1 lépésre van, az az eredetitől legfeljebb d + 1-re (egy csere = 2 lépés), így előbb az
    // eredetivel szűr: szavanként egy Levenshtein a változatok helyett (szentendre: 86 → 24 ms).
    // A LIMIT a tervezőnek is jelzi, hogy kevés szó jön, így a `place_word`-öt indexszel kapcsolja.
    channels.push(sql`SELECT pw.place_id, 1 - w.d::real / ${length} AS text,
        pw.importance, pw.lat, pw.lon
      FROM (
        SELECT word, d FROM (
          SELECT word, (
            SELECT min(levenshtein_less_equal(word, v, 2) + CASE WHEN v = ${q} THEN 0 ELSE 1 END)
            FROM unnest(ARRAY[${candidates}]::text[]) AS v
          ) AS d
          FROM place_vocab
          WHERE ${rare} AND first = ${q.charAt(0)} AND len BETWEEN ${length - 1} AND ${length + 1}
            AND levenshtein_less_equal(word, ${q}, ${maxDistance + 1}) <= ${maxDistance + 1}
        ) x WHERE d <= ${maxDistance} ORDER BY d LIMIT 50
      ) w JOIN place_word pw ON pw.word = w.word`);
  }

  const near = lat !== undefined && lon !== undefined;
  const centerLat = lat ?? 0;
  const kmPerLonDegree = KM_PER_DEGREE * Math.cos((centerLat * Math.PI) / 180);
  const proximity = near
    ? sql`${SCORE.proximity} * exp(-sqrt(
        ((lat - ${centerLat}) * ${KM_PER_DEGREE})^2 + ((lon - ${lon}) * ${kmPerLonDegree})^2
      ) / ${SCORE.proximityKm})`
    : sql`0`;

  return sql`
    WITH hits AS (${sql.join(channels, sql` UNION ALL `)}),
    scored AS (
      SELECT place_id, max(text + ${SCORE.importance} * importance + ${proximity}) AS score
      FROM hits GROUP BY place_id
      ORDER BY score DESC, place_id LIMIT ${SEARCH_LIMIT}
    )
    SELECT p.id, p.kind, p.name, p.name_en, p.name_hu, p.lat, p.lon,
      p.country, p.region, p.region_en, p.region_hu
    FROM scored s JOIN place p ON p.id = s.place_id
    ORDER BY s.score DESC, s.place_id`;
}
