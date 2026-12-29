# 14. A „Hova menjek?” közeli rangsora a hegyvidékek napi fájljából készül

Állapot: elfogadva (2026-12-28); a lista 2026-12-29 óta Európára szól

## Kontextus

A „Hova menjek?” panel eddig csak a repülővel elérhető célpontokat rangsorolta (ADR-0007). A legtöbb túrához nem kell repülő: az a kérdés, hogy a közelben melyik hegyvidéken lesz a legjobb idő egy adott napon.

A rangsorolt helyek forrásának lehetőségei:

- **A legjobb rácscellák a pontcsomagból.** Egész Európában működne, de a szomszédos cellák értéke szinte azonos, és egy cellának nincs neve. A lista ugyanannak a hegynek több pontját adná.
- **A közeli csúcsok a helykereső adatbázisából.** Van nevük, de egy hegység csúcsai ugyanazt a 0,1°-os értéket kapják. A lista az API-tól is függne.
- **A hegyvidékek listája.** A pipeline minden futásban kiszámolja 23 hegyvidék napi indexét, ugyanúgy, mint a reptéri körzetekét. Minden sor egy valódi úti cél, saját névvel.

## Döntés

- **Adat.** A rangsor a `free/runs/{run}/mountains/{activity}.json` fájlból dolgozik. A fájl sémája a `packages/contracts`-ban van (`MountainIndex`), és a manifest `mountains` listája mutat rá. A hegyvidék neve és közepe a fájlban van, így új hegyvidékhez nem kell az appot módosítani.
- **Rangsor.** A böngésző számolja: a kiindulóponttól adott távolságon belüli hegyvidékek, a kiválasztott nap indexe szerint. Egyenlőségnél a közelebbi van elöl. A távolság légvonalban értendő, a hegyvidék közepéig.
- **Nap.** Közös a térképével, így a lista és a térkép mindig ugyanazt a napot mutatja.
- **Felület.** Saját útvonal (`/nearby?o=lat,lon&r=km`), a `/trips` mellett. Ugyanannak a panelnek a két füle („Közel” és „Repülővel”); a fejléc gombja a közelit nyitja.
- **Kiindulópont.** Kereséssel vagy a saját helyzettel adható meg, két tizedesre kerekítve. A választás a lap bezárásáig megmarad, a böngésző nem tárolja.

## Következmények

- A lista 2026-12-29 óta Európa 207 ismertebb hegyvidéke (addig 23, Magyarország és a környéke). Ahol a megadott távolságon belül nincs egy sem, a panel kiírja. A bővítéshez a pipeline listájába (`areas/mountains.csv`) kell sort felvenni, az appot nem kell módosítani.
- A fájl így tömörítve 5 helyett 13 kB. A nap időjárása és a kijelölt csúcs (`weather`, `peak`) csak annál a 23 hegységnél van benne, amelynek saját oldala is van (ADR-0018).
- A `mountains` előtti futásoknál a közeli fül azt írja, hogy nincs rangsor; a repülős fül ettől függetlenül működik.
- A rangsor az API nélkül is működik. Az API csak a kiindulópont kereséséhez és nevéhez kell.
