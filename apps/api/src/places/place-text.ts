import type { Place, PlaceLanguage } from '@meteojoy/contracts';

/** A keresés jelöltcsatornáinak a normalizált szövegből számolt paraméterei. */
export interface SearchText {
  /** Normalizált keresett szöveg (`mj_normalize`). */
  q: string;
  /** Egy szó: a név belsejében kezdődő szó is előtagként számít. */
  singleWord: boolean;
  /**
   * Több szónál a legalább 3 betűs szavak: a találat a név szavaival egyező szavak arányát kapja
   * („kekes teto” → Kékes, „matra hegyseg” → Mátra). Egy szónál üres.
   */
  words: string[];
  /** Az utolsó szó rövidebb 3 betűnél (még gépelik, „mont bl”): a súlyok között ez is számít. */
  partialLastWord: boolean;
  /** A szótáras elgépelés-csatorna változatai (lásd `typoVariants`); üres, ha nem fut. */
  variants: string[];
  /** Az elgépelés-csatorna legnagyobb szerkesztési távolsága. */
  maxDistance: number;
}

/** A szótáras csatorna 4 betűtől fut, 6 betűtől két hibát is elfogad. */
const TYPO_MIN_LENGTH = 4;
const TYPO_TWO_EDITS_LENGTH = 6;

/**
 * A keresett szó és a szomszédos betűk cseréjével kapott alakjai. A Levenshtein-távolság a
 * felcserélt betűpárt két hibának számolja („kkees” → „kekes”), ezért a cserélt alakokkal is
 * összevetjük a szótárat, és a cserét egy hibának számítjuk.
 */
export function typoVariants(word: string): string[] {
  const variants = new Set([word]);
  // kódpontok, ahogy a Postgres `length()` és `levenshtein()` is számol
  const chars = Array.from(word);
  for (let i = 0; i < chars.length - 1; i++) {
    if (chars[i] === chars[i + 1]) continue;
    const swapped = [...chars];
    [swapped[i], swapped[i + 1]] = [chars[i + 1], chars[i]];
    variants.add(swapped.join(''));
  }
  return [...variants];
}

/** A többszavas csatorna szavainak legkisebb hossza (a rövidebb előtagra túl sok szó illik). */
const WORD_MIN_LENGTH = 3;

export function searchText(q: string): SearchText {
  const singleWord = !q.includes(' ');
  const length = Array.from(q).length;
  const typo = singleWord && length >= TYPO_MIN_LENGTH;
  const all = q.split(' ');
  const long = (w: string) => Array.from(w).length >= WORD_MIN_LENGTH;
  const words = singleWord ? [] : [...new Set(all.filter(long))];
  return {
    q,
    singleWord,
    words,
    partialLastWord: words.length > 0 && !long(all.at(-1) ?? ''),
    variants: typo ? typoVariants(q) : [],
    maxDistance: length >= TYPO_TWO_EDITS_LENGTH ? 2 : 1,
  };
}

/** A `place` tábla egy sora, ahogy a nyers SQL visszaadja. */
export type PlaceRow = {
  id: string;
  kind: string;
  name: string;
  name_en: string;
  name_hu: string;
  lat: number;
  lon: number;
  /** ISO 3166-1 alpha-2; a határon álló helyé több, szóközzel elválasztva (`AT HU`). */
  country: string;
  region: string;
  region_en: string;
  region_hu: string;
};

const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]+$/u;
const countryNames = new Map<PlaceLanguage, Intl.DisplayNames>();

function countryName(code: string, lang: PlaceLanguage): string {
  let names = countryNames.get(lang);
  if (!names) {
    names = new Intl.DisplayNames([lang], { type: 'region', fallback: 'code' });
    countryNames.set(lang, names);
  }
  return names.of(code) ?? code;
}

/**
 * A találat a felület nyelvén. A név: a nyelvi név, ha van; különben a helyi, de ha az nem latin
 * betűs (Москва), és van angol neve, magyarul is az angol. A pontosító sor: megye és ország, a
 * névvel egyező rész nélkül (Budapest, Budapest → Magyarország).
 */
export function presentPlace(row: PlaceRow, lang: PlaceLanguage): Place {
  const localName = LATIN.test(row.name) ? row.name : row.name_en || row.name;
  const name = lang === 'hu' ? row.name_hu || localName : row.name_en || row.name;
  const region =
    lang === 'hu' ? row.region_hu || row.region_en || row.region : row.region_en || row.region;
  const countries = row.country.split(' ').filter(Boolean);
  const parts = [region, countries.map((code) => countryName(code, lang)).join(' / ')].filter(
    (part) => part && part !== name,
  );
  return {
    id: row.id,
    name,
    detail: [...new Set(parts)].join(', '),
    lat: row.lat,
    lon: row.lon,
    kind: row.kind,
  };
}
