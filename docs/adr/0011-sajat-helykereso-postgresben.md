# 11. Saját helykereső Postgresben

Állapot: elfogadva (2026-12-27); felváltja a [0005](0005-helykereso-photonnal-indul.md)-öt

## Kontextus

A Photon nyilvános keresője nem használható (ADR-0005, felülvizsgálat), a szerver elkészült. A keresőnek elgépelés-tűrőnek kell lennie („kkees” → Kékes), gépelés közben is találnia kell („bud” → Budapest), több nyelven („Bécs”, „Vienna”), és a nevezetes helyet kell előre tennie a névrokonai előtt. Cél: p95 < 100 ms.

## Döntés

**Adat.** A pipeline `places` parancsa évente állítja elő a helylistát (`places.csv.gz`): az OSM települései, tájai, szigetei, nemzeti parkjai és nagy tavai a QLeverből, a csúcsok a csúcslistából, az ország az OSM határaiból, a megye a Natural Earthből (magyar és angol névvel; 2026-12-29-ig az ország is onnan jött, de a határa néhány km-t téved). A határon álló csúcsnak, nyeregnek és a határt átlépő tájnak több országa van (`AT HU`), háromnál több közös tájánál (Alpok) nem írunk országot. Európa kb. 858 ezer helye, 24 MB. Az OSM alternatív neve (`alt_name`) is kereshető: a „Naranjo de Bulnes” a Picu Urriellut adja, a találat a hely saját nevén jelenik meg. Minden helynek fontossága van (0–1): fajta, népszerűség (a Wikipedia-cikkek száma, mint a Nominatimnél) és méret (lakosság, kiterjedés, izoláció). Ha a Wikidata-elem csak a közigazgatási területen van, a település az azonos nevű, közeli terület elemét kapja.

**Import.** A lista helyben készül, mert a QLever a GitHub-runnernek 403-at ad (a letöltés kb. 300 MB), és `scp`-vel kerül a szerverre; ott `node dist/import-places.js <fájl vagy URL>` tölti be (`docker compose run --rm api-prod …`, a pontos parancs a szkript elején). COPY egy tranzakcióban, a régi lista csak sikeres betöltés után cserélődik. Ha a helyek száma 20%-nál többel csökkenne, nem cserél (`--force` a szándékos csökkenésre).

**Táblák** (Drizzle-migrációk, a `pg_trgm`, `fuzzystrmatch` és `unaccent` bővítménnyel):

- `place`: a hely adatai; `place_name`: a normalizált nevek (helyi, angol, magyar, szóköz nélkül is); `place_word`: a nevek szavai; `place_vocab`: a különböző szavak (kezdőbetű, hossz).
- A normalizálás (`mj_normalize`) az adatbázisban van, helyfüggetlen rendezéssel: kisbetű, ékezet nélkül, írásjel helyett szóköz. A rangsoroláshoz kellő fontosság és koordináta a keresőtáblákban is megvan, így csak a végső 8 találat kapcsolódik a `place`-hez.

**Keresés** (`GET /api/places/search?q=&lat=&lon=&lang=`): jelöltcsatornák egyetlen lekérdezésben, pontszám = szöveges egyezés + 0,6 × fontosság + 0,25 × közelség (a térkép közepétől 300 km-en 1/e).

- előtag a teljes névre és a név belső szavaira (B-fa, `text_pattern_ops`);
- több szónál szavanként előtag, a ritka szó többet ér (1 / ln(e + előfordulás)), és számít, a név hány szavát fedi le;
- egy szónál trigram (`word_similarity`, GIN) a hosszabb elgépelésre, és szótáras javítás a rövid szavakra (Levenshtein, a szomszédos betűk cseréje egy hibának számít). Ha legalább 1000 szó kezdődik a keresett szöveggel („mont”), ez a kettő kimarad: a találatok a pontos kezdetekből jönnek, a processzoridő viszont kb. harmadával kevesebb (2026-12-28).

A súlyokat 31 arany keresés rögzíti (`apps/api/test/places.golden.ts`), az e2e teszt Testcontainers-Postgresen fut a teljes listából kivágott fixture-rel.

**A pont neve** (`GET /api/places/nearest?lat=&lon=&lang=`): a kattintott pont vagy a saját helyzet települése, ha azon belül van, különben a legközelebbi („Parádsasvár közelében”). A távolságból a település sugara levonódik (város 8, kisváros 3, falu 1,5 km), így Budapest szélén Budapest a név, a Kékesen viszont nem a 27 km-re lévő Eger. A városrész és a tanya kimarad. 30 km-es doboz, részleges B-fa a településeken; a teljes listán kb. 5 ms. Ha a ponttól 200 m-en belül csúcs van, az a név, nem a település (2026-12-28): a megosztott csúcs linkjén is „Kékes” áll. A saját helyzetet a web kb. 1 km-re kerekíti, mielőtt bárhová (URL, API) kerülne.

**Web.** A böngésző közvetlenül az `api.meteojoy.com`-ot hívja (CORS: `*`, nyilvános adat, süti nélkül), fejlesztéskor a dev-server a helyi API-ra továbbít. A Photon kikerül, tartalék nélkül: a saját kereső nem függ külső szolgáltatótól, és a keresőszöveg nem jut harmadik félhez.

## Következmények

- A teljes listán az arany keresések melegen 30 ms (medián) és 60 ms (leglassabb) alatt válaszolnak (fejlesztői gép, Docker). A trigram több szóra nem fut, mert ott a GIN-keresés 50–80 ms; a többszavas elgépelést („mont blnc”) csak a szócsatorna kezeli, gyengébben.
- Az első betű elgépelését a szótáras javítás nem javítja (a jelöltek az azonos betűvel kezdődő szavak).
- Az angol név csak az OSM `name:en` címkéjéből jön: ahol hiányzik, az angol keresés nem talál (pl. „tatra mountains”).
- A válasz egy óráig gyorsítótárazható (`Cache-Control`); a webkliens a keresésnél a térkép közepét egy tizedesre (kb. 10 km) kerekíti, hogy a kérések ismétlődjenek; a közelség 300 km-en csökken 1/e-re, ezért ez a rangsort alig érinti. A pont nevénél három tizedes megy, mert a csúcs csak így ismerhető fel.
- A webes kereső az éles API első kiadásáig nem működik (az éles API a release-please kiadásával települ).
