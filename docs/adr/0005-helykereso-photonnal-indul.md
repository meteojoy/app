# 5. A helykereső a Photonnal indul, a saját API később jön

Állapot: felváltotta a [0011](0011-sajat-helykereso-postgresben.md) (2026-12-27); felülvizsgálva 2026-12-11 (lásd lent)

## Kontextus

A terv szerint a helykereső a saját API első végpontja: Postgres, `place` tábla az éves OSM-helylistából, normalizált névmező, trigram-index (`GET /api/places/search`). Ehhez szerver kell, ami még nincs. A keresőre viszont már most szükség van: a pontbuborék helynevet mutat, és telefonon a térkép tologatása lassú.

## Döntés

- Átmenetileg a böngésző közvetlenül a [Photon](https://photon.komoot.io) nyilvános keresőjét hívja: OSM-adat, kulcs nélkül, CORS-szal, elgépelés-tűrő („kkees” → Kékes). A kérés a térkép közepe felé súlyoz, a térkép keretére szűr, és csak településeket, tájakat, csúcsokat és közigazgatási egységeket kér (házakat és utcákat nem).
- A forrás egyetlen fájl mögött van (`apps/web/src/app/core/places/photon.ts`: kérés és válasz-feldolgozás). A találat típusa a szerződésben van (`Place`, `PlaceSearchResponse`), ugyanezt adja majd a saját API.
- A szerver után a saját API lesz az elsődleges forrás, a Photon a tartalék.

## Következmények

- A beírt keresőszöveg egy külső szolgáltatóhoz kerül (komoot, Németország); ezt az adatvédelmi tájékoztatónak tartalmaznia kell.
- A nyilvános Photon csak mérsékelt forgalomra való. Ha a forgalom nő, vagy a Photon nem elérhető, a saját API-t előbbre kell hozni (vagy saját Photon-példányt futtatni).
- A CSP `connect-src` része bővül a `https://photon.komoot.io` címmel; az átállásnál ez kikerül, ha a Photon nem marad tartalék.

## Felülvizsgálat (2026-12-11)

Az első napon a nyilvános Photon a böngészőből érkező (Referer-es) kérésekre 403-at adott, utána semmilyen kérésre nem válaszolt. Nem vállal rendelkezésre állást, és terhelésre tilt, ezért élő funkció nem épülhet rá. A saját API-s kereső lesz az elsődleges forrás; a Photon legfeljebb tartalék. Addig a kereső a „nem érhető el” üzenetet mutatja.
