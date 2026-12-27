-- A helykereső bővítményei (a hivatalos postgres image-ben benne vannak) és a normalizálás.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
-- Kisbetű, ékezet nélkül (ő → o, ß → ss, ø → o, ł → l), az írásjelek és szóközök helyén egy szóköz:
-- „Kékes-tető” → „kekes teto”. Az adat (az import) és a keresett szöveg is ezen megy át, így a
-- kettő mindig egyformán alakul. A `pg_c_utf8` rendezés a DB helybeállításától függetlenül
-- Unicode szerint kisbetűsít és osztályoz (a cirill és a görög betű is betű marad).
CREATE FUNCTION mj_normalize(value text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  RETURN trim(regexp_replace(
    public.unaccent('public.unaccent'::regdictionary, lower(value COLLATE "pg_c_utf8")) COLLATE "pg_c_utf8",
    '[^[:alnum:]]+', ' ', 'g'
  ));
