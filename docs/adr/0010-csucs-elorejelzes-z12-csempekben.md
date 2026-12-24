# 10. A csúcs-előrejelzés csúcsonkénti JSON, z12-es PMTiles-csempékben

Állapot: elfogadva (2026-12-23)

## Kontextus

A csúcs-előrejelzés (H1) a csúcslista 62 464 csúcsára ad idősort: a csúcs magasságában és két alacsonyabb szinten (közép, völgy) hőmérsékletet, szelet és hőérzetet; a csúcs egészére fagyhatárt, felhőt, csapadékot és halmazállapotot; később a túrázás indexét a csúcs magasságában. A csúcslista az OpenStreetMap csúcsaiból izoláció szerint válogat, ezért a kiválasztott csúcsok egymástól legalább 1 km-re vannak. A pipeline számol, az IFS 85 lépésén; a böngészőbe csak kész számok kerülnek.

Az app a kattintott csúcsról az OpenFreeMap-csempéből a helyet, a nevet és többnyire a magasságot tudja, az OSM-azonosítót nem. Kattintásonként egy kis kérés kell, futásonként kevés fájl.

Lehetőségek:

- **Csúcsonként egy fájl.** Futásonként 62 ezer írás, napi két futással havi 3,7 millió; az R2 ingyenes kerete havi 1 millió írás.
- **A pontcsomag rácscelláiba.** A csúcs nem rácspont, és egy cellába több csúcs is eshet.
- **Nyomási szintek a rácson, a magasságot az app interpolálja.** Minden csúcsra és pontra működne, de a fagyhatár, a felhő a csúcson, a korrekciók és az index a böngészőben számolódna. Később a keresőbarát csúcsoldalnak is ugyanezt kellene számolnia.
- **Egy PMTiles-archívum hozzáférési szintenként, a csúcsok a helyük szerinti csempékben.** Egy kattintás egy csempe, futásonként két fájl.

Csúcs csempénként (Web Mercator):

| zoom | csempék | medián | p99 | max |
| ---- | ------: | -----: | --: | --: |
| 11   |  23 221 |      1 |  20 |  39 |
| 12   |  39 147 |      1 |   7 |  14 |
| 13   |  52 534 |      1 |   3 |   7 |

Méret a 2026-12-22 00z-s IFS-futásból, 85 lépéssel, gzip-pel. A becslés felszíni idősorokkal készült a csúcsok helyén, mert a csúcsmagassági értékek még nem léteznek. A nyomási szintek idősorai simábbak, így a valódi méret várhatóan kisebb.

| tartalom                  | kódolás               | futásonként | csempe (medián / max) |
| ------------------------- | --------------------- | ----------: | --------------------: |
| időjárás (17 mező)        | bináris (int16/uint8) |       88 MB |           1,7 / 14 kB |
| időjárás (17 mező)        | JSON                  |      108 MB |           2,3 / 15 kB |
| + túrázási index (8 mező) | bináris               |      122 MB |           2,4 / 20 kB |
| + túrázási index (8 mező) | JSON                  |      163 MB |           3,4 / 26 kB |

## Döntés

- **Fájl:** `{free|premium}/runs/{run}/peaks.pmtiles`, a pontcsomag mellett. A napok felosztása ugyanaz: a 0–5. nap ingyenes, a többi Premium.
- **Csempe:** z12-es Web Mercator-csempe, benne a csempébe eső csúcsok. Csúcs nélküli csempe nincs.
- **Tartalom:** gzip-tömörített JSON (`PeakTile`). Csúcsonként tartalmazza:
  - az OSM-azonosítót, a helyet és a magasságot;
  - a három szint magasságát;
  - mezőnként egy tömböt kész számokkal (`null`: nincs adat).

  A mezők listáját a manifest `peaks` mezője adja: azonosító, változó, szint, mértékegység, lépés vagy nap. A tömbök sorrendje ezt követi, a hosszuk a csomag `steps` vagy `days` listájáé. A szerződés a `packages/contracts`-ban van (`Peaks`, `PeakTile`, `peak-tile.schema.json`).

- **Párosítás az appban:** a kattintott csúcs helyéből számolja a csempét. A csempében a legközelebbi csúcsot veszi 200 m-en belül, és ha a kattintott csúcsnak van magassága, legfeljebb 20 m eltéréssel. A csúcsok legalább 1 km-re vannak egymástól, így 200 m-en belül legfeljebb egy van.

  A kiválasztott pont helye három tizedesre kerekített, és a csúcs csempehatár közelében is lehet (a Kékes 50 m-re van tőle). Ezért az app a pont körüli 200 m-es doboz csempéit kéri le, általában egyet. A keresési találatnak és az URL-ből visszaállított pontnak nincs magassága, ott csak a távolság számít.

- **Miért JSON:** a bináris kódolás futásonként 20–35%-kal kisebb, kattintásonként viszont csak kb. 1 kB-tal. A csúcsadatokhoz (64 bites OSM-azonosító, hely, szintmagasságok) külön bináris fejléc kellene. A JSON-t a Zod-séma közvetlenül ellenőrzi, és a későbbi csúcsoldal is olvasni tudja dekódoló nélkül.

## Következmények

- A futás 110–165 MB-tal nő, mindkét hozzáférési szinttel együtt (eddig kb. 490 MB). Ha az R2-tárhely vagy a feltöltés szűk lesz, a tömbök bináris kódolásra válthatók, a címzés marad.
- Kattintásonként egy csempe, medián 2–3 kB, legfeljebb kb. 26 kB.
- Mérve az első változattal (2026-12-22 00z, 14 mező, index nélkül; az egész számok tizedes nélkül, a szél egész km/h): futásonként 101 MB, kattintásonként medián 1,1 kB, legfeljebb 10 kB.
- A további mezőkkel (22 mező: szintenként hőérzet, hó-hányad és felhő, a csúcson lökés, az egész csúcsra felhőalap; a relatív nedvesség kimaradt) ugyanarra a futásra 118 MB, kattintásonként medián 1,2 kB, legfeljebb 13 kB. A számítás helyben 3,5 perc futásonként (eddig kb. 1,6), ebből a hőérzet (UTCI) kb. 45 s.
- A túrázás indexével a csúcson (23 mező; a `tcc` és a `mucape` lépésenként 0,7 MB-tal növeli a letöltést) 125 MB, kattintásonként medián 1,3 kB, legfeljebb 13 kB. Az index mezője `kind: index`, `activity: hiking`, `level: summit`; az app a kocka tevékenységéhez keresi, más tevékenységnél nincs csúcsindex.
- A felszíni javítással (a völgyben a 2 m-es érték, a szél és a lökés a magasság szerint a 10 m-es és a szabad légköri keveréke; a `2t`, `2d`, `10u`, `10v` és `10fg` lépésenként 2,8 MB-tal növeli a letöltést) 112 MB, kattintásonként medián 1,2 kB, legfeljebb 13 kB. A mezők nem változtak. Ahol a modell domborzata a csúcs fölött van, a három szint egybeesik: az app ott csak a csúcsot mutatja.
- Ha egy csúcs nincs a listán (túl közel van egy magasabbhoz), nem kap csúcs-előrejelzést: a buborék a rácsértéket mutatja.
- Ha az OSM-pont két pillanatkép között csempehatáron át mozdul, a csúcs nem található. Ennek esélye kicsi, és a csúcslista évenkénti frissítése újra párba állítja őket.
- A csempék csúcsadatai az OpenStreetMapből származnak (ODbL). Ha a manifest `peaks` mezőt kap, a forrásmegjelölésbe az OpenStreetMap is bekerül.
